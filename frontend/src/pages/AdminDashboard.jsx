import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, auth } from '../firebaseClient';
import { ref, onValue, update, remove, set, serverTimestamp, get } from 'firebase/database';
import { signOut, onAuthStateChanged } from 'firebase/auth';

export default function AdminDashboard() {
  const [salonId, setSalonId] = useState(null);
  const [salonName, setSalonName] = useState("Loading...");
  const [queue, setQueue] = useState([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [serviceSettings, setServiceSettings] = useState({});
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [newServiceName, setNewServiceName] = useState("");

  const navigate = useNavigate();
  const prevQueueLength = useRef(0);
  const audioRef = useRef(new Audio('/notify.mp3'));

  // 1. SECURE AUTH & SALON LOOKUP
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate('/admin-login');
      } else {
        try {
          // Fetch the salon ID assigned to this admin's UID
          const configSnap = await get(ref(db, `adminConfig/${user.uid}`));

          if (configSnap.exists()) {
            const assignedSalonId = configSnap.val().salonId;
            const salonSnap = await get(ref(db, `salons/${assignedSalonId}`));
            
            setSalonName(salonSnap.exists() ? salonSnap.val().name : "Premium Salon");
            setSalonId(assignedSalonId);
            setIsAuthLoading(false);
          } else {
            // No salon assigned to this account
            console.error("No admin config found for this user.");
            navigate('/create-salon'); // Redirect to setup if they have no salon
          }
        } catch (err) {
          console.error("Auth lookup failed:", err);
          setIsAuthLoading(false);
        }
      }
    });
    return () => unsubscribeAuth();
  }, [navigate]);

  // 2. LIVE QUEUE & SETTINGS SYNC
  useEffect(() => {
    if (!salonId) return;

    // Sync Queue
    const queueRef = ref(db, `queue/${salonId}`);
    const unsubscribeQueue = onValue(queueRef, (snapshot) => {
      const data = snapshot.val();
      const list = data 
        ? Object.entries(data).map(([id, val]) => ({ id, ...val })).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)) 
        : [];

      if (soundEnabled && list.length > prevQueueLength.current) {
        audioRef.current.play().catch(() => {});
      }
      prevQueueLength.current = list.length;
      setQueue(list);
    });

    // Sync Global Service Times
    const settingsRef = ref(db, `settings/${salonId}/avgTimes`);
    const unsubscribeSettings = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists()) {
        setServiceSettings(snapshot.val());
      }
    });

    return () => {
      unsubscribeQueue();
      unsubscribeSettings();
    };
  }, [salonId, soundEnabled]);

  // --- DATABASE HANDLERS ---

  const handleUpdateGlobalTime = async (serviceName, newTime) => {
    const timeValue = parseInt(newTime) || 0;
    setServiceSettings(prev => ({ ...prev, [serviceName]: timeValue }));
    setIsSavingSettings(true);

    try {
      // Path matches the rule: settings/$salonId
      await set(ref(db, `settings/${salonId}/avgTimes/${serviceName}`), timeValue);
    } catch (err) {
      console.error("Settings sync failed:", err);
    } finally {
      setTimeout(() => setIsSavingSettings(false), 800);
    }
  };

  const handleServe = async (id) => {
    try {
      await update(ref(db, `queue/${salonId}/${id}`), { 
        status: 'serving', 
        servedAt: serverTimestamp() 
      });
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handleComplete = async (userData) => {
    try {
      // 1. Move to history
      const historyRef = ref(db, `history/${salonId}/${userData.id}`);
      await set(historyRef, { 
        ...userData, 
        completedAt: serverTimestamp(),
        adminUid: auth.currentUser.uid 
      });

      // 2. Remove from active queue
      await remove(ref(db, `queue/${salonId}/${userData.id}`));
    } catch (err) {
      alert("Error completing service. Check database permissions.");
      console.error(err);
    }
  };

  const handleClearAll = async () => {
    if (window.confirm(`Permanently clear all active tickets?`)) {
      try {
        await remove(ref(db, `queue/${salonId}`));
      } catch (err) {
        console.error("Clear failed:", err);
      }
    }
  };

  const handleAddService = async () => {
    if (!newServiceName.trim()) return;
    setIsSavingSettings(true);
    try {
      await set(ref(db, `settings/${salonId}/avgTimes/${newServiceName.trim()}`), 20);
      setNewServiceName("");
    } catch (err) {
      console.error("Add failed:", err);
    } finally {
      setIsSavingSettings(false);
    }
  };

  if (isAuthLoading) return <div style={loadingOverlay}>SECURE ACCESS INITIALIZING...</div>;

  return (
    <div style={{ backgroundColor: '#0B0C10', minHeight: '100vh', padding: '30px' }}>
      
      {/* HEADER */}
      <div style={headerStyle}>
        <div>
          <h1 style={{ color: '#fff', fontSize: '1.2rem', fontWeight: '900', margin: 0 }}>
            STAFF<span style={{ color: '#66FCF1' }}>PANEL</span>
          </h1>
          <p style={{ color: '#45A29E', fontSize: '11px', margin: 0, textTransform: 'uppercase', letterSpacing: '1px' }}>
            {salonName}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          <button onClick={() => setSoundEnabled(!soundEnabled)} style={utilityBtn(soundEnabled)}>
            {soundEnabled ? '🔊 ALERTS ON' : '🔇 MUTED'}
          </button>
          <button onClick={handleClearAll} style={clearBtn}>RESET QUEUE</button>
          <button onClick={() => signOut(auth)} style={logoutBtn}>LOGOUT</button>
        </div>
      </div>

      {/* SERVICE SETTINGS AREA */}
      <div style={settingsCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', alignItems: 'center' }}>
          <h2 style={settingsTitle}>LIVE DURATION ESTIMATES</h2>
          {isSavingSettings && <span style={syncBadge}>DATABASE SYNCING...</span>}
        </div>
        
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {Object.entries(serviceSettings).map(([name, time]) => (
            <div key={name} style={inputGroup}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                <label style={inputLabel}>{name}</label>
                <button 
                  onClick={() => remove(ref(db, `settings/${salonId}/avgTimes/${name}`))} 
                  style={smallDelBtn}
                >✕</button>
              </div>
              <div style={inputWrapper}>
                <input 
                  type="number" 
                  value={time} 
                  onChange={(e) => handleUpdateGlobalTime(name, e.target.value)}
                  className="service-time-input"
                  style={timeInput}
                />
                <span style={unitLabel}>MIN</span>
              </div>
            </div>
          ))}

          <div style={{ ...inputGroup, borderLeft: '1px solid #1f2833', paddingLeft: '20px' }}>
            <label style={{ ...inputLabel, color: '#45A29E' }}>NEW SERVICE</label>
            <div style={inputWrapper}>
              <input 
                placeholder="Ex: Beard..." 
                value={newServiceName} 
                onChange={(e) => setNewServiceName(e.target.value)}
                style={newServiceInput}
              />
              <button onClick={handleAddService} style={addBtn}>ADD</button>
            </div>
          </div>
        </div>
      </div>

      {/* QUEUE GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
        {queue.map((user, index) => (
          <div key={user.id} style={cardStyle(user.status)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <p style={{ color: '#45A29E', fontSize: '9px', fontWeight: '900' }}>ENTRY #{index + 1}</p>
                <h3 style={{ color: '#fff', margin: '5px 0', fontSize: '1.2rem' }}>{user.name}</h3>
                <p style={{ color: '#45A29E', fontSize: '11px', margin: 0 }}>{user.phone}</p>
                {user.payment?.status === 'paid' ? (
                  <div style={paymentBadgeStyle}>
                    PAID RS. {user.payment.amount} · {user.payment.method}
                  </div>
                ) : (
                  <div style={paymentPendingBadgeStyle}>PAYMENT PENDING</div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ color: '#66FCF1', fontSize: '1.8rem', fontWeight: '900', margin: 0 }}>{user.token}</p>
                <p style={{ color: '#45A29E', fontSize: '10px' }}>{user.totalDuration} MIN</p>
                {user.payment?.reference && <p style={paymentReferenceStyle}>{user.payment.reference}</p>}
              </div>
            </div>

            <div style={serviceContainer}>
              {user.services?.map((s, i) => (
                <span key={i} style={serviceTag}>{s}</span>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              {user.status === 'serving' ? (
                <button onClick={() => handleComplete(user)} style={completeBtn}>FINISH SERVICE</button>
              ) : (
                <button onClick={() => handleServe(user.id)} style={callBtn}>CALL TO COUNTER</button>
              )}
              <button onClick={() => { if(window.confirm("Remove?")) remove(ref(db, `queue/${salonId}/${user.id}`)) }} style={delBtn}>✕</button>
            </div>
          </div>
        ))}
      </div>

      {queue.length === 0 && (
        <div style={emptyState}>
          <div style={{ fontSize: '4rem', opacity: 0.2 }}>📭</div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: '900', marginTop: '20px' }}>NO ACTIVE TICKETS</h1>
          <p style={{ color: '#45A29E' }}>The queue is currently empty.</p>
        </div>
      )}

      <style>{`
        @keyframes pulse { 0% { opacity: 0.5; } 50% { opacity: 1; } 100% { opacity: 0.5; } }
        .service-time-input::-webkit-outer-spin-button,
        .service-time-input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .service-time-input[type='number'] {
          appearance: textfield;
          -moz-appearance: textfield;
        }
      `}</style>
    </div>
  );
}

// ... (Existing styles remain the same) ...
const settingsCard = { background: '#111418', border: '1px solid #1f2833', padding: '30px', borderRadius: '28px', marginBottom: '30px' };
const settingsTitle = { color: '#45A29E', fontSize: '10px', fontWeight: '900', letterSpacing: '2px', margin: 0, textTransform: 'uppercase' };
const inputGroup = { display: 'flex', flexDirection: 'column', minWidth: '190px' };
const inputLabel = { color: '#66FCF1', fontSize: '9px', fontWeight: '900', textTransform: 'uppercase', marginBottom: '8px' };
const inputWrapper = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', background: '#0B0C10', borderRadius: '22px', border: '1px solid #223142', padding: '18px 20px', minWidth: '190px', minHeight: '110px', boxSizing: 'border-box' };
const timeInput = { background: 'transparent', border: 'none', color: '#66FCF1', WebkitTextFillColor: '#66FCF1', opacity: 1, width: '88px', fontSize: '46px', lineHeight: 1, fontWeight: '900', outline: 'none', textAlign: 'right', letterSpacing: '1px', fontVariantNumeric: 'tabular-nums' };
const unitLabel = { color: '#45A29E', fontSize: '15px', fontWeight: '900', letterSpacing: '1px', minWidth: '40px', textAlign: 'left' };
const newServiceInput = { background: 'transparent', border: 'none', color: '#66FCF1', WebkitTextFillColor: '#66FCF1', width: '140px', fontSize: '20px', fontWeight: '800', outline: 'none', textAlign: 'left' };
const syncBadge = { color: '#66FCF1', fontSize: '9px', fontWeight: '900', animation: 'pulse 1.5s infinite' };
const smallDelBtn = { background: 'none', border: 'none', color: '#FF4C4C', cursor: 'pointer', fontSize: '10px', opacity: 0.5 };
const addBtn = { background: '#66FCF1', color: '#000', border: 'none', padding: '6px 15px', borderRadius: '8px', fontWeight: '900', fontSize: '10px', cursor: 'pointer', marginLeft: '10px' };
const headerStyle = { background: 'rgba(31, 40, 51, 0.5)', padding: '25px 35px', borderRadius: '25px', marginBottom: '25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #1f2833' };
const utilityBtn = (on) => ({ background: 'transparent', border: `1px solid ${on ? '#66FCF1' : '#1f2833'}`, color: on ? '#66FCF1' : '#45A29E', padding: '10px 18px', borderRadius: '12px', cursor: 'pointer', fontSize: '10px', fontWeight: '900' });
const clearBtn = { background: 'transparent', color: '#FF4C4C', border: '1px solid #FF4C4C', padding: '10px 18px', borderRadius: '12px', fontSize: '10px', cursor: 'pointer', fontWeight: '900' };
const logoutBtn = { background: '#66FCF1', color: '#0B0C10', border: 'none', padding: '10px 20px', borderRadius: '12px', fontSize: '10px', cursor: 'pointer', fontWeight: '900' };
const cardStyle = (status) => ({ border: status === 'serving' ? '2px solid #66FCF1' : '1px solid #1f2833', padding: '30px', background: status === 'serving' ? 'rgba(102, 252, 241, 0.03)' : '#111418', borderRadius: '30px', transition: '0.3s' });
const serviceContainer = { display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '20px 0', padding: '15px 0', borderTop: '1px solid #1f2833' };
const serviceTag = { background: 'rgba(69, 162, 158, 0.1)', color: '#45A29E', fontSize: '9px', padding: '5px 12px', borderRadius: '8px', fontWeight: '900', textTransform: 'uppercase' };
const callBtn = { flex: 3, background: '#66FCF1', color: '#0B0C10', border: 'none', padding: '15px', borderRadius: '15px', fontWeight: '900', cursor: 'pointer', textTransform: 'uppercase', fontSize: '11px' };
const completeBtn = { flex: 3, background: '#fff', color: '#000', border: 'none', padding: '15px', borderRadius: '15px', fontWeight: '900', cursor: 'pointer', textTransform: 'uppercase', fontSize: '11px' };
const delBtn = { flex: 1, background: 'rgba(255, 76, 76, 0.05)', color: '#FF4C4C', border: '1px solid rgba(255, 76, 76, 0.1)', borderRadius: '15px', cursor: 'pointer', fontWeight: '900' };
const paymentBadgeStyle = { display: 'inline-flex', marginTop: '12px', padding: '6px 10px', borderRadius: '999px', background: 'rgba(102, 252, 241, 0.08)', color: '#66FCF1', border: '1px solid rgba(102, 252, 241, 0.18)', fontSize: '9px', fontWeight: '900', letterSpacing: '0.5px' };
const paymentPendingBadgeStyle = { display: 'inline-flex', marginTop: '12px', padding: '6px 10px', borderRadius: '999px', background: 'rgba(255, 76, 76, 0.08)', color: '#FF4C4C', border: '1px solid rgba(255, 76, 76, 0.18)', fontSize: '9px', fontWeight: '900', letterSpacing: '0.5px' };
const paymentReferenceStyle = { margin: '8px 0 0 0', color: '#fff', opacity: 0.65, fontSize: '9px', letterSpacing: '0.5px' };
const loadingOverlay = { minHeight: '100vh', backgroundColor: '#0B0C10', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#66FCF1', fontWeight: '900', letterSpacing: '3px', fontSize: '12px' };
const emptyState = { textAlign: 'center', marginTop: '12vh', color: '#1f2833' };
