import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebaseClient';
import { equalTo, get, onValue, orderByChild, query, ref } from 'firebase/database';
import SiteFooter from '../components/SiteFooter';
import { calculateDistanceKm, fetchNearbySalonPlaces, geocodeLocation, getCurrentPosition, reverseGeocode } from '../utils/location';

const HOLD_FEE_INR = 99;
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let razorpayScriptPromise;

const loadRazorpayScript = () => {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser environment required.'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);

  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = RAZORPAY_CHECKOUT_URL;
      script.async = true;
      script.onload = () => resolve(window.Razorpay);
      script.onerror = () => reject(new Error('Failed to load Razorpay Checkout.'));
      document.body.appendChild(script);
    });
  }

  return razorpayScriptPromise;
};

const createRazorpayCheckout = (options) =>
  new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      ...options,
      modal: {
        ondismiss: () => reject(new Error('Payment was cancelled before completion.')),
      },
      handler: (response) => resolve(response),
    });

    checkout.on('payment.failed', (response) => {
      reject(new Error(response?.error?.description || 'Payment failed in Razorpay Checkout.'));
    });

    checkout.open();
  });

export default function Home() {
  const [view, setView] = useState('choice');
  const [salons, setSalons] = useState([]);
  const [joinCode, setJoinCode] = useState('');
  const [selectedSalon, setSelectedSalon] = useState(null);
  const [selectedServices, setSelectedServices] = useState([]);
  const [availableServices, setAvailableServices] = useState({});
  const [formData, setFormData] = useState({ name: '', phone: '', email: '' });
  const [loading, setLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState('idle');
  const [liveQueueWait, setLiveQueueWait] = useState(0);
  const [userLocation, setUserLocation] = useState(null);
  const [userLocationLabel, setUserLocationLabel] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [salonDistances, setSalonDistances] = useState({});
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [nearbyPlacesLoading, setNearbyPlacesLoading] = useState(false);
  const navigate = useNavigate();

  const totalServiceDuration = selectedServices.reduce((acc, service) => acc + service.duration, 0);

  useEffect(() => {
    const salonsRef = ref(db, 'salons');
    const unsubscribe = onValue(salonsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setSalons(Object.entries(data).map(([id, val]) => ({ id, ...val })));
      } else {
        setSalons([]);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!selectedSalon?.id) return undefined;

    const settingsRef = ref(db, `settings/${selectedSalon.id}/avgTimes`);
    const unsubscribeSettings = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists()) {
        setAvailableServices(snapshot.val());
      } else {
        setAvailableServices({ Haircut: 30 });
      }
    });

    const queueRef = ref(db, `queue/${selectedSalon.id}`);
    const waitingQueueQuery = query(queueRef, orderByChild('status'), equalTo('waiting'));
    const unsubscribeQueue = onValue(waitingQueueQuery, (snapshot) => {
      let totalWait = 0;
      if (snapshot.exists()) {
        snapshot.forEach((child) => {
          totalWait += child.val().totalDuration || 0;
        });
      }
      setLiveQueueWait(totalWait);
    });

    return () => {
      unsubscribeSettings();
      unsubscribeQueue();
    };
  }, [selectedSalon]);

  useEffect(() => {
    if (!userLocation || salons.length === 0) return undefined;

    let cancelled = false;

    const enrichSalonDistances = async () => {
      const distanceMap = {};

      for (const salon of salons) {
        try {
          let latitude = salon.latitude;
          let longitude = salon.longitude;

          if ((!latitude || !longitude) && salon.location) {
            const geocodedSalon = await geocodeLocation(salon.location);
            latitude = geocodedSalon.latitude;
            longitude = geocodedSalon.longitude;
          }

          if (latitude && longitude) {
            distanceMap[salon.id] = calculateDistanceKm(userLocation, {
              latitude: Number(latitude),
              longitude: Number(longitude),
            });
          }
        } catch (error) {
          console.error(`Distance lookup failed for salon ${salon.name}:`, error);
        }
      }

      if (!cancelled) {
        setSalonDistances(distanceMap);
      }
    };

    enrichSalonDistances();

    return () => {
      cancelled = true;
    };
  }, [salons, userLocation]);

  const salonsToDisplay = [...salons].sort((first, second) => {
    const firstDistance = salonDistances[first.id];
    const secondDistance = salonDistances[second.id];

    if (typeof firstDistance === 'number' && typeof secondDistance === 'number') {
      return firstDistance - secondDistance;
    }
    if (typeof firstDistance === 'number') return -1;
    if (typeof secondDistance === 'number') return 1;
    return first.name.localeCompare(second.name);
  });

  const handleJoinByCode = async (event) => {
    event.preventDefault();
    if (!joinCode.trim()) return;

    setLoading(true);

    try {
      const salonsRef = ref(db, 'salons');
      const codeQuery = query(salonsRef, orderByChild('joinCode'), equalTo(joinCode.trim().toUpperCase()));
      const snapshot = await get(codeQuery);

      if (!snapshot.exists()) {
        alert('Salon code not found. Please check and try again.');
        return;
      }

      const data = snapshot.val();
      const salonId = Object.keys(data)[0];
      setSelectedSalon({ id: salonId, ...data[salonId] });
      setView('register');
    } catch (error) {
      console.error(error);
      alert('Search failed. Check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleLookupTicket = async (event) => {
    event.preventDefault();
    setLoading(true);

    try {
      const queueRef = ref(db, `queue/${selectedSalon.id}`);
      const phoneQuery = query(queueRef, orderByChild('phone'), equalTo(formData.phone.trim()));
      const snapshot = await get(phoneQuery);

      if (!snapshot.exists()) {
        alert('No tickets found for this phone number.');
        return;
      }

      const tickets = snapshot.val();
      const foundId = Object.keys(tickets).reverse().find((key) => {
        const ticket = tickets[key];
        return (
          ticket.email?.toLowerCase() === formData.email.trim().toLowerCase() &&
          ticket.status !== 'completed' &&
          ticket.status !== 'cancelled'
        );
      });

      if (foundId) {
        navigate(`/status/${selectedSalon.id}/${foundId}`);
      } else {
        alert('No active ticket found. Your session may have been completed.');
      }
    } catch (error) {
      console.error('Lookup error:', error);
      alert('Error searching database. Please verify Firebase rules are updated.');
    } finally {
      setLoading(false);
    }
  };

  const handleUseMyLocation = async () => {
    setLocationLoading(true);
    setLocationError('');
    setNearbyPlaces([]);
    setNearbyPlacesLoading(true);

    try {
      const position = await getCurrentPosition();
      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      const reverseResult = await reverseGeocode(coords);

      setUserLocation(coords);
      setUserLocationLabel(reverseResult.displayName || 'Current location detected');

      const places = await fetchNearbySalonPlaces({
        latitude: coords.latitude,
        longitude: coords.longitude,
        radiusMeters: 2000,
      });
      setNearbyPlaces(places);
    } catch (error) {
      console.error('User location fetch failed:', error);
      setLocationError(error.message || 'Unable to use current location right now.');
    } finally {
      setLocationLoading(false);
      setNearbyPlacesLoading(false);
    }
  };

  const toggleService = (name, duration) => {
    const isSelected = selectedServices.some((service) => service.name === name);

    if (isSelected) {
      setSelectedServices(selectedServices.filter((service) => service.name !== name));
      return;
    }

    setSelectedServices([...selectedServices, { name, duration }]);
  };

  const validateCustomerDetails = () => {
    if (!formData.name.trim() || !formData.phone.trim() || !formData.email.trim()) {
      alert('Please fill in your details.');
      return false;
    }
    return true;
  };

  const handleGoToPayment = () => {
    if (selectedServices.length === 0) {
      alert('Please select at least one service.');
      return;
    }

    if (!validateCustomerDetails()) return;
    setView('payment');
  };

  const handlePaymentAndBook = async () => {
    if (!selectedSalon?.id) {
      alert('Please select a salon again.');
      setView('choice');
      return;
    }

    if (selectedServices.length === 0) {
      alert('Please select at least one service.');
      setView('select-services');
      return;
    }

    if (!validateCustomerDetails()) return;

    setLoading(true);
    setView('searching');
    setSyncStatus('processing-payment');

    try {
      await loadRazorpayScript();

      const createOrderResponse = await fetch(`${API_BASE_URL}/api/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salonId: selectedSalon.id,
          salonName: selectedSalon.name,
          customer: formData,
          services: selectedServices,
        }),
      });

      const orderData = await createOrderResponse.json();

      if (!createOrderResponse.ok) {
        throw new Error(orderData.error || 'Could not create Razorpay order.');
      }

      setSyncStatus('opening-checkout');

      const paymentResult = await createRazorpayCheckout({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: selectedSalon.name,
        description: `Queue hold payment for ${selectedSalon.name}`,
        image: '/logo.png',
        order_id: orderData.orderId,
        prefill: {
          name: formData.name,
          email: formData.email,
          contact: formData.phone,
        },
        notes: {
          salonId: selectedSalon.id,
          salonName: selectedSalon.name,
        },
        theme: {
          color: '#66FCF1',
        },
      });

      setSyncStatus('verifying-payment');

      const verifyResponse = await fetch(`${API_BASE_URL}/api/payments/verify-and-book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...paymentResult,
          salonId: selectedSalon.id,
          salonName: selectedSalon.name,
          customer: formData,
          services: selectedServices,
        }),
      });

      const verifyData = await verifyResponse.json();

      if (!verifyResponse.ok) {
        throw new Error(verifyData.error || 'Payment verification failed.');
      }

      setSyncStatus('success');
      setTimeout(() => navigate(`/status/${selectedSalon.id}/${verifyData.ticketId}`), 1500);
    } catch (error) {
      console.error('Razorpay flow failed:', error);
      alert(error.message || 'Payment capture failed. Please try again.');
      setView('payment');
      setSyncStatus('idle');
    } finally {
      setLoading(false);
    }
  };

  const ViewChoice = () => (
    <div style={{ animation: 'fadeIn 0.5s ease' }}>
      <div style={logoWrapperStyle}>
        <img
          src="/logo.png"
          alt="SmartQueue Logo"
          style={logoImgStyle}
          onError={(event) => {
            event.target.src = 'https://via.placeholder.com/80?text=SQ';
          }}
        />
      </div>
      <h1 style={logoTextStyle}>
        SMART<span style={{ color: '#66FCF1' }}>QUEUE</span>
      </h1>
      <p style={subtitleStyle}>PREMIUM WAITING EXPERIENCE</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        <button onClick={() => setView('enter-code')} className="glow-btn-primary">
          JOIN QUEUE
        </button>
        <button onClick={() => setView('select-salon-lookup')} className="glow-btn-status">
          CHECK MY STATUS
        </button>
        <button onClick={() => setView('select-salon')} style={secondaryBtnStyle}>
          BROWSE LOCATIONS
        </button>
        <button onClick={handleUseMyLocation} disabled={locationLoading} style={locationButtonStyle}>
          {locationLoading ? 'FETCHING YOUR LOCATION...' : 'USE MY LOCATION'}
        </button>
      </div>
      {userLocationLabel && <div style={locationBadgeStyle}>Nearest salons around: {userLocationLabel}</div>}
      {locationError && <div style={locationErrorStyle}>{locationError}</div>}
      {userLocationLabel && (
        <div style={nearbyPlacesCardStyle}>
          <div style={nearbyPlacesHeaderStyle}>
            <span style={nearbyPlacesTitleStyle}>SALONS & SPAS WITHIN 2 KM</span>
            {nearbyPlacesLoading && <span style={nearbyPlacesLoadingStyle}>SEARCHING...</span>}
          </div>

          {!nearbyPlacesLoading && nearbyPlaces.length === 0 && (
            <p style={nearbyPlacesEmptyStyle}>No nearby salon or spa names were found from live map data in this radius.</p>
          )}

          <div style={nearbyPlacesListStyle}>
            {nearbyPlaces.map((place) => (
              <div key={place.id} style={nearbyPlaceItemStyle}>
                <div>
                  <p style={nearbyPlaceNameStyle}>{place.name}</p>
                  <p style={nearbyPlaceMetaStyle}>
                    {(place.category || 'salon').toUpperCase()}
                    {place.address ? ` · ${place.address}` : ''}
                  </p>
                </div>
                <span style={nearbyPlaceDistanceStyle}>{place.distanceKm.toFixed(1)} km</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div style={staffDividerStyle}>
        <button onClick={() => navigate('/admin-login')} style={staffLinkStyle}>
          STAFF PORTAL
        </button>
      </div>
      <SiteFooter />
    </div>
  );

  return (
    <div style={containerStyle}>
      <div className="glass-card" style={cardContainerStyle}>
        {view === 'choice' && <ViewChoice />}

        {view === 'enter-code' && (
          <form onSubmit={handleJoinByCode} style={{ animation: 'fadeIn 0.5s ease' }}>
            <button type="button" onClick={() => setView('choice')} style={backArrowStyle}>
              {'<- BACK'}
            </button>
            <h2 style={viewHeaderStyle}>ENTER ACCESS CODE</h2>
            <input
              required
              maxLength="6"
              placeholder="CODE..."
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              style={{ ...inputStyle, fontSize: '28px', letterSpacing: '8px', fontWeight: '900', color: '#66FCF1' }}
            />
            <button type="submit" disabled={loading} className="glow-btn-primary" style={{ marginTop: '30px' }}>
              {loading ? 'LOCATING...' : 'ENTER SALON'}
            </button>
          </form>
        )}

        {(view === 'select-salon' || view === 'select-salon-lookup') && (
          <div style={{ animation: 'fadeIn 0.5s ease' }}>
            <button onClick={() => setView('choice')} style={backArrowStyle}>
              {'<- BACK'}
            </button>
            <h2 style={viewHeaderStyle}>SELECT LOCATION</h2>
            <div style={scrollListStyle}>
              {salonsToDisplay.map((salon) => (
                <div
                  key={salon.id}
                  onClick={() => {
                    setSelectedSalon(salon);
                    setView(view === 'select-salon-lookup' ? 'lookup-form' : 'register');
                  }}
                  style={salonCardStyle}
                >
                  <div style={{ textAlign: 'left' }}>
                    <h3 style={{ color: '#fff', margin: 0, fontSize: '14px' }}>{salon.name}</h3>
                    <p style={{ color: '#45A29E', fontSize: '10px', textTransform: 'uppercase' }}>{salon.location}</p>
                    {typeof salonDistances[salon.id] === 'number' && (
                      <p style={distanceTextStyle}>{salonDistances[salon.id].toFixed(1)} km away</p>
                    )}
                  </div>
                  <div style={{ color: '#66FCF1', fontSize: '10px', fontWeight: '900' }}>GO</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'lookup-form' && (
          <form onSubmit={handleLookupTicket} style={{ animation: 'fadeIn 0.5s ease' }}>
            <button type="button" onClick={() => setView('choice')} style={backArrowStyle}>
              {'<- BACK'}
            </button>
            <h2 style={viewHeaderStyle}>FIND YOUR TICKET</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <input
                required
                type="email"
                placeholder="Email Address"
                onChange={(event) => setFormData({ ...formData, email: event.target.value })}
                style={inputStyle}
              />
              <input
                required
                type="tel"
                placeholder="Mobile Number"
                onChange={(event) => setFormData({ ...formData, phone: event.target.value })}
                style={inputStyle}
              />
              <button type="submit" disabled={loading} className="glow-btn-primary">
                {loading ? 'SEARCHING...' : 'VIEW STATUS'}
              </button>
            </div>
          </form>
        )}

        {view === 'register' && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setView('select-services');
            }}
            style={{ animation: 'fadeIn 0.5s ease' }}
          >
            <button type="button" onClick={() => setView('choice')} style={backArrowStyle}>
              {'<- BACK'}
            </button>
            <div style={headerLineStyle}>
              <h2 style={{ color: '#fff', margin: 0, fontSize: '1.2rem' }}>{selectedSalon?.name}</h2>
              <p style={{ color: '#45A29E', fontSize: '9px', letterSpacing: '1px' }}>ENTER YOUR DETAILS</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '30px' }}>
              <input
                required
                placeholder="Full Name"
                value={formData.name}
                onChange={(event) => setFormData({ ...formData, name: event.target.value })}
                style={inputStyle}
              />
              <input
                required
                type="email"
                placeholder="Email (for ticket updates)"
                value={formData.email}
                onChange={(event) => setFormData({ ...formData, email: event.target.value })}
                style={inputStyle}
              />
              <input
                required
                type="tel"
                placeholder="Phone Number"
                value={formData.phone}
                onChange={(event) => setFormData({ ...formData, phone: event.target.value })}
                style={inputStyle}
              />
              <button type="submit" className="glow-btn-primary">
                NEXT: SELECT SERVICES
              </button>
            </div>
          </form>
        )}

        {view === 'select-services' && (
          <div style={{ animation: 'fadeIn 0.5s ease', textAlign: 'left' }}>
            <button onClick={() => setView('register')} style={backArrowStyle}>
              {'<- BACK'}
            </button>

            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <h2 style={{ color: '#fff', fontSize: '1rem', margin: 0 }}>CHOOSE SERVICES</h2>
              <p style={{ color: '#66FCF1', fontSize: '10px', marginTop: '5px', letterSpacing: '1px', fontWeight: 'bold' }}>
                LIVE QUEUE WAIT: {liveQueueWait} MINS
              </p>
            </div>

            <div style={scrollListStyle}>
              {Object.entries(availableServices).map(([name, duration]) => {
                const isSelected = selectedServices.some((service) => service.name === name);
                return (
                  <div key={name} onClick={() => toggleService(name, duration)} style={serviceItemStyle(isSelected)}>
                    <span style={{ color: isSelected ? '#66FCF1' : '#fff', fontWeight: 'bold', fontSize: '13px' }}>
                      {name.toUpperCase()}
                    </span>
                    <span style={{ color: isSelected ? '#66FCF1' : '#45A29E', fontSize: '12px' }}>{duration}m</span>
                  </div>
                );
              })}
            </div>

            <div style={footerSummaryStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#66FCF1', fontWeight: '900' }}>
                <span style={{ fontSize: '10px' }}>MY SERVICE TIME</span>
                <span>{totalServiceDuration} MINS</span>
              </div>
              <button onClick={handleGoToPayment} className="glow-btn-primary" style={{ marginTop: '20px' }}>
                CONTINUE TO PAYMENT
              </button>
            </div>
          </div>
        )}

        {view === 'payment' && (
          <div style={{ animation: 'fadeIn 0.5s ease', textAlign: 'left' }}>
            <button onClick={() => setView('select-services')} style={backArrowStyle}>
              {'<- BACK'}
            </button>

            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <h2 style={{ color: '#fff', fontSize: '1rem', margin: 0 }}>PAY TO HOLD YOUR SPOT</h2>
              <p style={{ color: '#45A29E', fontSize: '10px', letterSpacing: '1px', marginTop: '8px' }}>
                This now uses real Razorpay test-mode checkout.
              </p>
            </div>

            <div style={paymentSummaryCardStyle}>
              <div style={paymentSummaryRowStyle}>
                <span style={paymentSummaryLabelStyle}>SALON</span>
                <span style={paymentSummaryValueStyle}>{selectedSalon?.name}</span>
              </div>
              <div style={paymentSummaryRowStyle}>
                <span style={paymentSummaryLabelStyle}>SERVICES</span>
                <span style={paymentSummaryValueStyle}>{selectedServices.length}</span>
              </div>
              <div style={paymentSummaryRowStyle}>
                <span style={paymentSummaryLabelStyle}>SERVICE TIME</span>
                <span style={paymentSummaryValueStyle}>{totalServiceDuration} MINS</span>
              </div>
              <div style={{ ...paymentSummaryRowStyle, marginTop: '18px', paddingTop: '18px', borderTop: '1px solid rgba(102, 252, 241, 0.08)' }}>
                <span style={{ ...paymentSummaryLabelStyle, color: '#66FCF1' }}>QUEUE HOLD FEE</span>
                <span style={{ ...paymentSummaryValueStyle, color: '#66FCF1', fontSize: '1.1rem' }}>Rs. {HOLD_FEE_INR}</span>
              </div>
            </div>

            <div style={selectedServicesWrapStyle}>
              {selectedServices.map((service) => (
                <span key={service.name} style={selectedServicePillStyle}>
                  {service.name} | {service.duration}m
                </span>
              ))}
            </div>

            <div style={paymentHintCardStyle}>
              <p style={paymentHintTitleStyle}>Razorpay Checkout</p>
              <p style={paymentHintTextStyle}>Pay with UPI, card, wallet, or netbanking inside the Razorpay popup.</p>
              <p style={paymentHintTextStyle}>Use Razorpay test credentials until you switch to live keys.</p>
            </div>

            <button
              onClick={handlePaymentAndBook}
              disabled={loading}
              className="glow-btn-primary"
              style={{ marginTop: '24px' }}
            >
              {loading ? 'CONNECTING TO RAZORPAY...' : `PAY RS. ${HOLD_FEE_INR} WITH RAZORPAY`}
            </button>
          </div>
        )}

        {view === 'searching' && (
          <div style={{ padding: '80px 0' }}>
            <div className={syncStatus === 'success' ? 'check-mark' : 'scanner-line'}>{syncStatus === 'success' && 'OK'}</div>
            <h2 style={{ color: '#66FCF1', fontSize: '1.1rem', fontWeight: '900', letterSpacing: '3px' }}>
              {syncStatus === 'processing-payment' && 'CREATING SECURE ORDER...'}
              {syncStatus === 'opening-checkout' && 'OPENING RAZORPAY CHECKOUT...'}
              {syncStatus === 'verifying-payment' && 'VERIFYING PAYMENT...'}
              {syncStatus === 'success' && 'QUEUE SPOT HELD'}
            </h2>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes pulseGlowBtn {
          0% { box-shadow: 0 0 5px rgba(102, 252, 241, 0.2); }
          50% { box-shadow: 0 0 20px rgba(102, 252, 241, 0.5); }
          100% { box-shadow: 0 0 5px rgba(102, 252, 241, 0.2); }
        }

        @keyframes pulseBorderBtn {
          0% { border-color: rgba(102, 252, 241, 0.3); box-shadow: inset 0 0 5px rgba(102, 252, 241, 0.05); }
          50% { border-color: rgba(102, 252, 241, 0.8); box-shadow: inset 0 0 15px rgba(102, 252, 241, 0.1); }
          100% { border-color: rgba(102, 252, 241, 0.3); box-shadow: inset 0 0 5px rgba(102, 252, 241, 0.05); }
        }

        .glow-btn-primary {
          background: #66FCF1;
          color: #000;
          border: none;
          padding: 20px;
          border-radius: 18px;
          font-weight: 900;
          cursor: pointer;
          transition: all 0.3s ease;
          width: 100%;
          text-transform: uppercase;
          font-size: 12px;
          animation: pulseGlowBtn 3s infinite;
        }

        .glow-btn-primary:hover {
          transform: scale(1.02);
          box-shadow: 0 0 30px rgba(102, 252, 241, 0.8) !important;
          animation: none;
        }

        .glow-btn-primary:disabled {
          opacity: 0.7;
          cursor: not-allowed;
          transform: none;
        }

        .glow-btn-status {
          background: rgba(31, 40, 51, 0.5);
          border: 1px solid #1f2833;
          color: #66FCF1;
          padding: 18px;
          border-radius: 18px;
          font-weight: bold;
          cursor: pointer;
          width: 100%;
          transition: all 0.3s ease;
          font-size: 12px;
          animation: pulseBorderBtn 4s infinite alternate;
        }

        .glow-btn-status:hover {
          background: rgba(102, 252, 241, 0.1);
          border-color: #66FCF1;
          animation: none;
          box-shadow: 0 0 15px rgba(102, 252, 241, 0.3);
        }

        .scanner-line {
          width: 100px;
          height: 2px;
          background: #66FCF1;
          margin: 0 auto 40px auto;
          box-shadow: 0 0 15px #66FCF1;
          animation: scan 1s infinite alternate;
        }

        .check-mark {
          font-size: 42px;
          color: #66FCF1;
          margin-bottom: 30px;
          animation: fadeIn 0.3s ease;
          font-weight: 900;
        }

        @keyframes scan {
          from { transform: scaleX(0.5); opacity: 0.2; }
          to { transform: scaleX(1.5); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  background: 'radial-gradient(circle at 50% 0%, rgba(102, 252, 241, 0.08), transparent 34%), #0B0C10',
  padding: '32px',
};

const cardContainerStyle = {
  width: 'min(100%, 960px)',
  textAlign: 'center',
  padding: '72px 72px',
  minHeight: 'calc(100vh - 120px)',
  background: 'linear-gradient(145deg, rgba(17, 20, 24, 0.98), rgba(10, 13, 17, 0.98))',
  border: '1px solid #1f2833',
  borderRadius: '40px',
  position: 'relative',
  overflow: 'hidden',
  boxShadow: '0 35px 90px -30px rgba(0, 0, 0, 0.75)',
};

const logoWrapperStyle = {
  width: '100px',
  height: '100px',
  margin: '0 auto 25px auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '24px',
  background: 'rgba(102, 252, 241, 0.03)',
  border: '1px solid rgba(102, 252, 241, 0.2)',
  boxShadow: '0 0 20px rgba(0, 0, 0, 0.3)',
  overflow: 'hidden',
};

const logoImgStyle = {
  width: '75%',
  height: '75%',
  objectFit: 'contain',
  filter: 'drop-shadow(0 0 8px rgba(102, 252, 241, 0.4))',
};

const logoTextStyle = { color: '#fff', fontSize: 'clamp(2.8rem, 5vw, 5rem)', fontWeight: '900', margin: 0, letterSpacing: '-2px' };
const subtitleStyle = { color: '#45A29E', fontSize: '12px', marginBottom: '56px', letterSpacing: '7px', fontWeight: 'bold' };
const viewHeaderStyle = { color: '#fff', marginBottom: '34px', fontSize: '1.35rem', fontWeight: '900' };
const backArrowStyle = {
  position: 'absolute',
  top: '35px',
  left: '35px',
  background: 'none',
  border: 'none',
  color: '#45A29E',
  fontSize: '10px',
  cursor: 'pointer',
  fontWeight: 'bold',
};
const secondaryBtnStyle = {
  background: 'transparent',
  border: 'none',
  color: '#45A29E',
  padding: '10px',
  borderRadius: '15px',
  cursor: 'pointer',
  fontSize: '11px',
  fontWeight: 'bold',
  textDecoration: 'underline',
};
const staffDividerStyle = { marginTop: '50px', borderTop: '1px solid #1f2833', paddingTop: '30px' };
const staffLinkStyle = { background: 'none', border: 'none', color: '#1f2833', fontSize: '9px', cursor: 'pointer', letterSpacing: '1px' };
const inputStyle = {
  width: '100%',
  padding: '20px',
  borderRadius: '18px',
  background: '#0B0C10',
  border: '1px solid #1f2833',
  color: '#fff',
  fontSize: '14px',
  textAlign: 'center',
  outline: 'none',
  transition: '0.3s',
  boxSizing: 'border-box',
};
const headerLineStyle = { textAlign: 'left', borderLeft: '3px solid #66FCF1', paddingLeft: '20px' };
const scrollListStyle = { display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '420px', overflowY: 'auto', paddingRight: '5px' };
const salonCardStyle = {
  background: '#1a1a1a',
  border: '1px solid #1f2833',
  padding: '20px',
  borderRadius: '20px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  cursor: 'pointer',
  transition: '0.2s',
};
const serviceItemStyle = (selected) => ({
  padding: '20px',
  borderRadius: '18px',
  cursor: 'pointer',
  display: 'flex',
  justifyContent: 'space-between',
  background: selected ? 'rgba(102, 252, 241, 0.05)' : '#1a1a1a',
  border: selected ? '1px solid #66FCF1' : '1px solid #1f2833',
  transition: '0.2s',
});
const footerSummaryStyle = { marginTop: '36px', borderTop: '1px solid #1f2833', paddingTop: '32px' };
const paymentSummaryCardStyle = {
  background: 'linear-gradient(180deg, rgba(102, 252, 241, 0.08), rgba(17, 20, 24, 0.95))',
  border: '1px solid rgba(102, 252, 241, 0.18)',
  borderRadius: '22px',
  padding: '20px',
  marginBottom: '18px',
};
const paymentSummaryRowStyle = { display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' };
const paymentSummaryLabelStyle = { color: '#45A29E', fontSize: '10px', fontWeight: '900', letterSpacing: '1px' };
const paymentSummaryValueStyle = { color: '#fff', fontSize: '12px', fontWeight: '900', textAlign: 'right' };
const selectedServicesWrapStyle = { display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' };
const selectedServicePillStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 12px',
  borderRadius: '999px',
  fontSize: '10px',
  fontWeight: '900',
  color: '#66FCF1',
  background: 'rgba(102, 252, 241, 0.06)',
  border: '1px solid rgba(102, 252, 241, 0.15)',
};
const paymentHintCardStyle = {
  background: '#121920',
  border: '1px solid #1f2833',
  borderRadius: '22px',
  padding: '18px 20px',
};
const paymentHintTitleStyle = { color: '#66FCF1', fontSize: '11px', fontWeight: '900', letterSpacing: '1px', margin: '0 0 8px 0' };
const paymentHintTextStyle = { color: '#45A29E', fontSize: '11px', lineHeight: 1.6, margin: 0 };
const locationButtonStyle = {
  background: 'rgba(102, 252, 241, 0.08)',
  border: '1px solid rgba(102, 252, 241, 0.22)',
  color: '#66FCF1',
  padding: '16px',
  borderRadius: '18px',
  fontWeight: '900',
  cursor: 'pointer',
  width: '100%',
  transition: 'all 0.3s ease',
  fontSize: '12px',
  letterSpacing: '1px',
};
const locationBadgeStyle = {
  marginTop: '18px',
  padding: '14px 16px',
  borderRadius: '16px',
  background: 'rgba(102, 252, 241, 0.08)',
  border: '1px solid rgba(102, 252, 241, 0.16)',
  color: '#66FCF1',
  fontSize: '11px',
  fontWeight: '700',
  lineHeight: 1.6,
};
const locationErrorStyle = {
  marginTop: '18px',
  padding: '14px 16px',
  borderRadius: '16px',
  background: 'rgba(255, 76, 76, 0.08)',
  border: '1px solid rgba(255, 76, 76, 0.18)',
  color: '#FF4C4C',
  fontSize: '11px',
  fontWeight: '700',
  lineHeight: 1.6,
};
const distanceTextStyle = {
  color: '#66FCF1',
  fontSize: '11px',
  margin: '8px 0 0 0',
  fontWeight: '700',
};
const nearbyPlacesCardStyle = {
  marginTop: '20px',
  background: 'rgba(17, 24, 32, 0.92)',
  border: '1px solid rgba(102, 252, 241, 0.12)',
  borderRadius: '22px',
  padding: '18px',
  textAlign: 'left',
};
const nearbyPlacesHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  marginBottom: '14px',
};
const nearbyPlacesTitleStyle = {
  color: '#66FCF1',
  fontSize: '11px',
  fontWeight: '900',
  letterSpacing: '1.5px',
};
const nearbyPlacesLoadingStyle = {
  color: '#45A29E',
  fontSize: '10px',
  fontWeight: '800',
  letterSpacing: '1px',
};
const nearbyPlacesEmptyStyle = {
  margin: 0,
  color: '#45A29E',
  fontSize: '11px',
  lineHeight: 1.6,
};
const nearbyPlacesListStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
};
const nearbyPlaceItemStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '14px',
  alignItems: 'flex-start',
  padding: '12px 14px',
  borderRadius: '16px',
  background: '#0f1419',
  border: '1px solid rgba(102, 252, 241, 0.08)',
};
const nearbyPlaceNameStyle = {
  margin: '0 0 6px 0',
  color: '#fff',
  fontSize: '13px',
  fontWeight: '800',
};
const nearbyPlaceMetaStyle = {
  margin: 0,
  color: '#45A29E',
  fontSize: '10px',
  lineHeight: 1.5,
};
const nearbyPlaceDistanceStyle = {
  color: '#66FCF1',
  fontSize: '11px',
  fontWeight: '900',
  whiteSpace: 'nowrap',
};
