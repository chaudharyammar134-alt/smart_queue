import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebaseClient';
import { ref, onValue, remove } from 'firebase/database';

export default function QueueStatus() {
  const { salonId, ticketId } = useParams();
  const navigate = useNavigate();
  
  const [myTicket, setMyTicket] = useState(null);
  const [fullQueue, setFullQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (!salonId || !ticketId || salonId === 'undefined') {
      navigate('/');
      return;
    }

    const queueRef = ref(db, `queue/${salonId}`);
    
    const unsubscribe = onValue(queueRef, (snapshot) => {
      const data = snapshot.val();
      
      if (data) {
        // Create a sorted list of everyone who isn't 'completed' or 'cancelled'
        const list = Object.entries(data)
          .map(([id, val]) => ({ id, ...val }))
          .filter(t => t.status !== 'completed' && t.status !== 'cancelled')
          .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        
        setFullQueue(list);
        
        const found = list.find(t => String(t.id) === String(ticketId));
        if (found) {
          setMyTicket(found);
        } else {
          // Check if ticket was completed (it would be removed from the active list filter)
          setMyTicket('not_found');
        }
      } else {
        setMyTicket('not_found');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [salonId, ticketId, navigate]);

  const handleReturnHome = () => {
    setIsExiting(true);
    setTimeout(() => navigate('/'), 500);
  };

  const handleCancel = async () => {
    if (window.confirm("Are you sure you want to leave your spot in line?")) {
      try {
        await remove(ref(db, `queue/${salonId}/${ticketId}`));
        handleReturnHome();
      } catch (err) {
        console.error("Cancellation failed:", err);
      }
    }
  };

  if (loading) {
    return (
      <div style={containerStyle}>
        <div className="scanner-line"></div>
        <h2 style={syncTextStyle}>SYNCING LIVE DATA...</h2>
        <style>{`
            .scanner-line { width: 100px; height: 2px; background: #66FCF1; margin-bottom: 20px; box-shadow: 0 0 15px #66FCF1; animation: scan 1.5s infinite ease-in-out; }
            @keyframes scan { 0%, 100% { transform: scaleX(0.5); opacity: 0.2; } 50% { transform: scaleX(2); opacity: 1; } }
        `}</style>
      </div>
    );
  }

  // --- REDIRECT IF COMPLETED ---
  if (myTicket === 'not_found') {
    return (
      <div style={{...containerStyle, opacity: isExiting ? 0 : 1}}>
        <div className="glass-card float-anim" style={cardContainerStyle}>
          <div style={{ fontSize: '3.5rem', marginBottom: '10px' }}>✨</div>
          <h2 style={successTitleStyle}>SESSION COMPLETE</h2>
          <p style={successDescStyle}>Your ticket is no longer active.</p>
          <button onClick={handleReturnHome} className="glow-btn-home">BACK TO HOME</button>
        </div>
      </div>
    );
  }

  // --- LIVE CALCULATIONS ---
  // Position 1 means you are next. 
  const myIndexInQueue = fullQueue.findIndex(t => String(t.id) === String(ticketId));
  const position = myIndexInQueue + 1;
  
  // Calculate wait time by summing durations of everyone IN FRONT of you
  const waitTime = fullQueue
    .slice(0, myIndexInQueue)
    .reduce((acc, curr) => acc + (parseInt(curr.totalDuration) || 0), 0);
  const hasPaidHold = myTicket.payment?.status === 'paid';

  return (
    <div style={{...containerStyle, opacity: isExiting ? 0 : 1, transition: '0.5s ease'}}>
      <div className="glass-card" style={cardContainerStyle}>
        
        {/* STATUS HEADER */}
        <div style={{ marginBottom: '35px' }}>
          <div style={statusBadgeStyle(myTicket.status)}>
            {myTicket.status === 'serving' ? '● SERVING NOW' : '⌛ IN QUEUE'}
          </div>
          
          {/* Small Brand Logo for Status Page */}
          <div style={logoWrapperSmallStyle}>
             <img 
               src="/logo.png" 
               alt="Logo" 
               style={logoImgSmallStyle} 
               onError={(e) => { e.target.style.display = 'none'; }}
             />
          </div>

          <p style={salonNameStyle}>{myTicket.salonName || "SMART QUEUE"}</p>
          <h1 style={ticketTokenStyle}>
            {myTicket.token}
          </h1>
          <p style={{ color: '#fff', fontSize: '12px', opacity: 0.8 }}>{myTicket.name}</p>
        </div>

        {/* LIVE STATS */}
        <div style={statsContainerStyle}>
            <div style={posCircleStyle}>
                <span style={statLabelStyle}>POSITION</span>
                <span style={statMainValueStyle}>{myTicket.status === 'serving' ? 'UP' : position}</span>
            </div>
            <div style={waitInfoStyle}>
                <p style={statLabelStyle}>EST. WAIT</p>
                <h2 style={waitValueStyle}>
                    {myTicket.status === 'serving' ? 0 : waitTime} <span style={{ fontSize: '0.9rem', color: '#45A29E' }}>MIN</span>
                </h2>
            </div>
        </div>

        {/* SERVICE SUMMARY */}
        <div style={receiptBoxStyle}>
          <p style={receiptHeaderStyle}>YOUR SERVICES</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {myTicket.services?.map((s, i) => (
              <div key={i} style={serviceItemStyle}>
                <span>{s.toUpperCase()}</span>
                <span style={{ color: '#66FCF1', fontSize: '10px', fontWeight: '900' }}>READY</span>
              </div>
            ))}
          </div>
          <div style={totalDurationStyle}>
            <span>TOTAL SESSION TIME</span>
            <span>{myTicket.totalDuration} MINS</span>
          </div>

          {hasPaidHold && (
            <div style={paymentBoxStyle}>
              <div style={paymentRowStyle}>
                <span style={paymentLabelStyle}>QUEUE HOLD</span>
                <span style={paymentValueStyle}>PAID</span>
              </div>
              <div style={paymentRowStyle}>
                <span style={paymentLabelStyle}>AMOUNT</span>
                <span style={paymentValueStyle}>
                  Rs. {myTicket.payment.amount} via {myTicket.payment.method}
                </span>
              </div>
              <div style={paymentRowStyle}>
                <span style={paymentLabelStyle}>REFERENCE</span>
                <span style={paymentReferenceStyle}>{myTicket.payment.reference}</span>
              </div>
            </div>
          )}
        </div>

        {/* ACTIONS */}
        <div style={{ marginTop: '30px' }}>
            <button onClick={handleReturnHome} className="action-btn-secondary">DASHBOARD</button>
            {myTicket.status !== 'serving' && (
              <button onClick={handleCancel} style={cancelBtnStyle}>CANCEL APPOINTMENT</button>
            )}
        </div>
      </div>
      
      <style>{`
        @keyframes entry { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        .glass-card { animation: entry 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
        
        .action-btn-secondary { 
            width: 100%; background: transparent; border: 1px solid #1f2833; color: #45A29E; 
            padding: 16px; border-radius: 14px; cursor: pointer; font-weight: 900; font-size: 11px; 
            margin-bottom: 12px; transition: 0.3s; letter-spacing: 1px; text-transform: uppercase; 
        }
        .action-btn-secondary:hover { 
            border-color: #66FCF1; color: #66FCF1; background: rgba(102, 252, 241, 0.02); 
            box-shadow: 0 0 15px rgba(102, 252, 241, 0.1);
        }

        .glow-btn-home { 
            margin-top: 15px; padding: 14px 40px; background: #66FCF1; color: #0B0C10; 
            border: none; border-radius: 12px; font-size: 11px; font-weight: 900; 
            cursor: pointer; text-transform: uppercase; box-shadow: 0 0 15px rgba(102, 252, 241, 0.3);
        }
        
        .float-anim { animation: float 4s ease-in-out infinite; }
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
      `}</style>
    </div>
  );
}

// --- STYLES ---
const containerStyle = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0B0C10', padding: '20px' };
const cardContainerStyle = { width: '100%', maxWidth: '380px', padding: '45px 30px', background: '#111418', border: '1px solid #1f2833', borderRadius: '35px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' };
const syncTextStyle = { color: '#66FCF1', fontSize: '10px', fontWeight: '900', letterSpacing: '2px', marginTop: '10px' };
const successTitleStyle = { color: '#fff', fontSize: '1.6rem', fontWeight: '900', margin: '15px 0', letterSpacing: '1px' };
const successDescStyle = { color: '#45A29E', marginBottom: '20px', fontSize: '14px', lineHeight: '1.6' };
const salonNameStyle = { color: '#45A29E', fontSize: '9px', letterSpacing: '3px', marginTop: '15px', fontWeight: '900', textTransform: 'uppercase' };
const ticketTokenStyle = { color: '#fff', fontSize: '3.8rem', margin: '5px 0', fontWeight: '900', letterSpacing: '-2px' };
const statusBadgeStyle = (status) => ({ display: 'inline-block', padding: '6px 16px', borderRadius: '50px', background: status === 'serving' ? '#66FCF1' : 'rgba(102, 252, 241, 0.03)', color: status === 'serving' ? '#0B0C10' : '#66FCF1', fontSize: '9px', fontWeight: '900', border: '1px solid rgba(102, 252, 241, 0.2)', letterSpacing: '1px' });
const statsContainerStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(31, 40, 51, 0.4)', padding: '22px', borderRadius: '22px', marginBottom: '30px', border: '1px solid rgba(255,255,255,0.03)' };
const posCircleStyle = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', borderRight: '1px solid rgba(69, 162, 158, 0.2)', paddingRight: '25px' };
const waitInfoStyle = { flex: 1, textAlign: 'right' };
const statLabelStyle = { color: '#45A29E', fontSize: '9px', fontWeight: '900', letterSpacing: '1px', marginBottom: '8px' };
const statMainValueStyle = { fontSize: '2.8rem', fontWeight: '900', color: '#66FCF1', lineHeight: '1' };
const waitValueStyle = { color: '#fff', fontSize: '2.2rem', margin: '0', fontWeight: '900' };
const receiptBoxStyle = { background: '#0D1117', padding: '20px', borderRadius: '22px', border: '1px solid #1f2833', textAlign: 'left' };
const receiptHeaderStyle = { color: '#45A29E', fontSize: '9px', fontWeight: '900', marginBottom: '15px', letterSpacing: '1px' };
const serviceItemStyle = { display: 'flex', justifyContent: 'space-between', color: '#C9D1D9', fontSize: '11px', fontWeight: '700', letterSpacing: '0.5px' };
const totalDurationStyle = { marginTop: '15px', display: 'flex', justifyContent: 'space-between', color: '#66FCF1', fontSize: '10px', fontWeight: '900', borderTop: '1px solid rgba(102, 252, 241, 0.1)', paddingTop: '15px' };
const paymentBoxStyle = { marginTop: '15px', paddingTop: '15px', borderTop: '1px solid rgba(102, 252, 241, 0.1)', display: 'flex', flexDirection: 'column', gap: '10px' };
const paymentRowStyle = { display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' };
const paymentLabelStyle = { color: '#45A29E', fontSize: '9px', fontWeight: '900', letterSpacing: '1px' };
const paymentValueStyle = { color: '#66FCF1', fontSize: '10px', fontWeight: '900', textAlign: 'right' };
const paymentReferenceStyle = { color: '#fff', fontSize: '10px', fontWeight: '700', textAlign: 'right' };
const cancelBtnStyle = { background: 'none', border: 'none', color: '#FF4C4C', fontSize: '11px', fontWeight: '800', cursor: 'pointer', opacity: 0.6, marginTop: '15px', textTransform: 'uppercase', letterSpacing: '1px' };

// LOGO STYLES
const logoWrapperSmallStyle = { 
  margin: '20px auto 10px auto', 
  width: '64px', 
  height: '64px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '16px',
  background: 'rgba(102, 252, 241, 0.03)',
  border: '1px solid rgba(102, 252, 241, 0.1)',
};

const logoImgSmallStyle = { 
  width: '70%', 
  height: '70%', 
  objectFit: 'contain',
  filter: 'drop-shadow(0 0 5px rgba(102, 252, 241, 0.3))'
};
