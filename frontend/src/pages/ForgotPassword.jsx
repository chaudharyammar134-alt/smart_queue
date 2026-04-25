import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebaseClient';
import { sendPasswordResetEmail } from 'firebase/auth';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      await sendPasswordResetEmail(auth, email);
      setMessage("Check your inbox for password reset instructions.");
    } catch (err) {
      setError("Failed to send reset email. Please check the address.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={containerStyle}>
      <div className="glass-card" style={cardStyle}>
        <button onClick={() => navigate('/admin-login')} style={backArrowStyle}>← BACK TO LOGIN</button>
        
        <div style={iconCircleStyle}>🔑</div>
        
        <h1 style={titleStyle}>RESET <span style={{ color: '#66FCF1' }}>PASSWORD</span></h1>
        <p style={subtitleStyle}>ENTER YOUR EMAIL TO RECEIVE A RESET LINK</p>

        {error && <div style={errorBoxStyle}>{error}</div>}
        {message && <div style={successBoxStyle}>{message}</div>}

        <form onSubmit={handleReset} style={formStyle}>
          <div style={inputGroupStyle}>
            <label style={labelStyle}>REGISTERED EMAIL</label>
            <input 
              required 
              type="email" 
              placeholder="admin@salon.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle} 
            />
          </div>

          <button type="submit" disabled={loading} className="glow-btn-reset">
            {loading ? 'SENDING...' : 'SEND RESET LINK'}
          </button>
        </form>
      </div>

      <style>{`
        .glow-btn-reset { 
            background: #66FCF1; color: #000; border: none; padding: 18px;
            border-radius: 14px; font-weight: 900; cursor: pointer; 
            transition: 0.3s; margin-top: 10px; letter-spacing: 1px;
        }
        .glow-btn-reset:hover { transform: translateY(-2px); box-shadow: 0 10px 25px rgba(102, 252, 241, 0.2); }
        .glow-btn-reset:disabled { background: #1f2833; color: #45A29E; }
      `}</style>
    </div>
  );
}

// --- STYLES ---
const containerStyle = { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0B0C10', padding: '20px' };
const cardStyle = { width: '100%', maxWidth: '400px', padding: '50px 30px', background: '#111418', border: '1px solid #1f2833', borderRadius: '35px', textAlign: 'center', position: 'relative' };
const backArrowStyle = { position: 'absolute', top: '30px', left: '30px', background: 'none', border: 'none', color: '#45A29E', fontSize: '10px', fontWeight: '800', cursor: 'pointer' };
const iconCircleStyle = { fontSize: '2rem', marginBottom: '20px' };
const titleStyle = { color: '#fff', fontSize: '1.8rem', fontWeight: '900', margin: 0 };
const subtitleStyle = { color: '#45A29E', fontSize: '9px', marginBottom: '35px', letterSpacing: '2px' };
const formStyle = { display: 'flex', flexDirection: 'column', gap: '20px' };
const inputGroupStyle = { textAlign: 'left' };
const labelStyle = { color: '#66FCF1', fontSize: '9px', fontWeight: '900', letterSpacing: '2px', marginBottom: '8px', display: 'block' };
const inputStyle = { width: '100%', padding: '16px', borderRadius: '12px', background: '#1a1a1a', border: '1px solid #333', color: '#fff', outline: 'none' };
const errorBoxStyle = { background: 'rgba(255, 76, 76, 0.1)', color: '#FF4C4C', padding: '12px', borderRadius: '10px', fontSize: '12px', marginBottom: '20px', border: '1px solid rgba(255, 76, 76, 0.2)' };
const successBoxStyle = { background: 'rgba(102, 252, 241, 0.1)', color: '#66FCF1', padding: '12px', borderRadius: '10px', fontSize: '12px', marginBottom: '20px', border: '1px solid rgba(102, 252, 241, 0.2)' };