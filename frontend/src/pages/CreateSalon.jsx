import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, auth } from '../firebaseClient';
import { push, ref, update } from 'firebase/database';
import { createUserWithEmailAndPassword, onAuthStateChanged } from 'firebase/auth';
import { geocodeLocation, getCurrentPosition, reverseGeocode } from '../utils/location';

export default function CreateSalon() {
  const [salonName, setSalonName] = useState('');
  const [location, setLocation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationSummary, setLocationSummary] = useState('');
  const [locationCoords, setLocationCoords] = useState(null);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser || null);
    });
    return () => unsubscribe();
  }, []);

  const generateJoinCode = () => Math.random().toString(36).substring(2, 8).toUpperCase();

  const handleUseCurrentLocation = async () => {
    setError('');
    setLocationLoading(true);

    try {
      const position = await getCurrentPosition();
      const reverseResult = await reverseGeocode({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      setLocationCoords({
        latitude: reverseResult.latitude,
        longitude: reverseResult.longitude,
      });
      setLocation(reverseResult.displayName);
      setLocationSummary(`Pinned from current location: ${reverseResult.displayName}`);
    } catch (err) {
      console.error('Current location lookup failed:', err);
      setError(err.message || 'Unable to fetch current location.');
    } finally {
      setLocationLoading(false);
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setError('');

    if (!salonName.trim() || !location.trim()) {
      setError('Please fill salon name and location.');
      return;
    }

    let activeUser = user;

    if (!activeUser) {
      if (!email.trim() || !password || !confirmPassword) {
        setError('Please enter email and password to create your partner account.');
        return;
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);

    try {
      if (!activeUser) {
        const credentials = await createUserWithEmailAndPassword(auth, email.trim(), password);
        activeUser = credentials.user;
        setUser(activeUser);
      }

      const resolvedLocation = locationCoords || (await geocodeLocation(location.trim()));
      setLocationCoords({
        latitude: resolvedLocation.latitude,
        longitude: resolvedLocation.longitude,
      });
      setLocationSummary(`Location verified: ${resolvedLocation.displayName}`);

      const newSalonId = push(ref(db, 'salons')).key;
      const generatedJoinCode = generateJoinCode();

      const salonData = {
        id: newSalonId,
        name: salonName.trim(),
        location: location.trim(),
        formattedAddress: resolvedLocation.displayName,
        latitude: resolvedLocation.latitude,
        longitude: resolvedLocation.longitude,
        joinCode: generatedJoinCode,
        owner: activeUser.uid,
        createdAt: new Date().toISOString(),
        partnerEmail: activeUser.email || email.trim().toLowerCase(),
      };

      const defaultServices = {
        Haircut: 30,
        'Beard Trim': 15,
        Shave: 20,
        Styling: 25,
      };

      const updates = {};
      updates[`/salons/${newSalonId}`] = salonData;
      updates[`/adminConfig/${activeUser.uid}`] = {
        salonId: newSalonId,
        role: 'admin',
        email: activeUser.email || email.trim().toLowerCase(),
      };
      updates[`/settings/${newSalonId}/avgTimes`] = defaultServices;

      await update(ref(db), updates);

      alert(`Success! Your Salon Join Code is: ${generatedJoinCode}`);
      navigate('/admin-dashboard');
    } catch (err) {
      console.error('Registration error:', err);

      switch (err.code) {
        case 'auth/email-already-in-use':
          setError('That email is already registered. Please log in from the staff portal instead.');
          break;
        case 'auth/invalid-email':
          setError('Please enter a valid email address.');
          break;
        case 'auth/weak-password':
          setError('Choose a stronger password with at least 6 characters.');
          break;
        default:
          setError('Registration failed. Please verify Firebase Auth and database write access are enabled.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={containerStyle}>
      <div className="glass-card" style={cardStyle}>
        <button type="button" onClick={() => navigate('/admin-login')} style={backLinkStyle}>
          {'<- BACK TO STAFF LOGIN'}
        </button>

        <h1 style={logoTextStyle}>
          SMART<span style={{ color: '#66FCF1' }}>QUEUE</span>
        </h1>
        <p style={subtitleStyle}>SETUP YOUR PREMIUM SALON</p>

        {error && <div style={errorStyle}>{error}</div>}

        <form onSubmit={handleCreate} style={formStyle}>
          {!user && (
            <>
              <div style={inputGroup}>
                <label style={labelStyle}>PARTNER EMAIL</label>
                <input
                  required
                  type="email"
                  placeholder="owner@salon.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={rowStyle}>
                <div style={inputGroup}>
                  <label style={labelStyle}>PASSWORD</label>
                  <input
                    required
                    type="password"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div style={inputGroup}>
                  <label style={labelStyle}>CONFIRM</label>
                  <input
                    required
                    type="password"
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </>
          )}

          {user && (
            <div style={sessionBadgeStyle}>
              Signed in as {user.email || 'partner account'}
            </div>
          )}

          <div style={inputGroup}>
            <label style={labelStyle}>SALON NAME</label>
            <input
              required
              placeholder="e.g. MasterCut Professionals"
              value={salonName}
              onChange={(event) => setSalonName(event.target.value)}
              style={inputStyle}
            />
          </div>

          <div style={inputGroup}>
            <label style={labelStyle}>CITY / LOCATION</label>
            <input
              required
              placeholder="e.g. Koramangala, Bengaluru"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              style={inputStyle}
            />
          </div>

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locationLoading}
            style={ghostButtonStyle}
          >
            {locationLoading ? 'FETCHING CURRENT LOCATION...' : 'USE CURRENT SALON LOCATION'}
          </button>

          {locationSummary && <div style={sessionBadgeStyle}>{locationSummary}</div>}

          <button type="submit" disabled={loading} className="glow-btn-primary" style={buttonStyle}>
            {loading ? 'CREATING PARTNER SETUP...' : 'CREATE PARTNER & SALON'}
          </button>
        </form>
      </div>

      <style>{`
        .glass-card {
          animation: fadeIn 0.5s ease-out;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .glow-btn-primary {
          background: #66FCF1;
          color: #000;
          border: none;
          padding: 18px;
          border-radius: 15px;
          font-weight: 900;
          cursor: pointer;
          transition: 0.3s;
          width: 100%;
          letter-spacing: 1px;
        }
        .glow-btn-primary:hover {
          transform: translateY(-2px);
          box-shadow: 0 5px 20px rgba(102, 252, 241, 0.4);
        }
        .glow-btn-primary:disabled {
          background: #1f2833;
          color: #45A29E;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  backgroundColor: '#0B0C10',
  padding: '20px',
};

const cardStyle = {
  width: '100%',
  maxWidth: '520px',
  textAlign: 'center',
  padding: '50px 40px',
  background: '#111418',
  border: '1px solid #1f2833',
  borderRadius: '35px',
  boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
  position: 'relative',
};

const logoTextStyle = { color: '#fff', fontSize: '2rem', fontWeight: '900', margin: 0 };
const subtitleStyle = { color: '#45A29E', fontSize: '10px', marginBottom: '30px', letterSpacing: '3px' };
const formStyle = { display: 'flex', flexDirection: 'column', gap: '20px' };
const inputGroup = { textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 };
const rowStyle = { display: 'flex', gap: '14px' };
const labelStyle = { color: '#66FCF1', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px' };
const inputStyle = {
  width: '100%',
  padding: '15px',
  borderRadius: '12px',
  background: '#0B0C10',
  border: '1px solid #1f2833',
  color: '#fff',
  fontSize: '14px',
  outline: 'none',
  boxSizing: 'border-box',
};
const buttonStyle = { marginTop: '10px' };
const errorStyle = {
  background: 'rgba(255, 76, 76, 0.08)',
  border: '1px solid rgba(255, 76, 76, 0.18)',
  color: '#FF4C4C',
  padding: '14px',
  borderRadius: '14px',
  fontSize: '12px',
  fontWeight: '700',
  marginBottom: '18px',
};
const backLinkStyle = {
  position: 'absolute',
  top: '24px',
  left: '28px',
  background: 'none',
  border: 'none',
  color: '#45A29E',
  fontSize: '10px',
  fontWeight: '900',
  cursor: 'pointer',
};
const sessionBadgeStyle = {
  background: 'rgba(102, 252, 241, 0.08)',
  border: '1px solid rgba(102, 252, 241, 0.18)',
  color: '#66FCF1',
  padding: '12px 14px',
  borderRadius: '14px',
  fontSize: '12px',
  fontWeight: '700',
  textAlign: 'left',
};
const ghostButtonStyle = {
  background: 'transparent',
  color: '#66FCF1',
  border: '1px solid rgba(102, 252, 241, 0.3)',
  borderRadius: '14px',
  padding: '14px 16px',
  cursor: 'pointer',
  fontSize: '11px',
  fontWeight: '900',
  letterSpacing: '1px',
};
