import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebaseClient';
import { signInWithEmailAndPassword } from 'firebase/auth';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  
  const navigate = useNavigate();

  useEffect(() => {
    if (isShaking) {
      const timer = setTimeout(() => setIsShaking(false), 400);
      return () => clearTimeout(timer);
    }
  }, [isShaking]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/admin-dashboard'); 
    } catch (err) {
      setIsShaking(true);
      switch (err.code) {
        case 'auth/invalid-email':
          setError("That email address doesn't look right.");
          break;
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          setError("Incorrect email or password. Please try again.");
          break;
        case 'auth/too-many-requests':
          setError("Too many attempts. Account temporarily locked.");
          break;
        default:
          setError("Authentication failed. Please check your connection.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={containerStyle}>
      <div className={`glass-card ${isShaking ? 'shake' : ''}`} style={cardContainerStyle}>
        
        <button onClick={() => navigate('/')} style={backArrowStyle}>
          ← RETURN TO APP
        </button>

        {/* Updated Logo Section */}
        <div style={logoWrapperStyle}>
          <img 
            src="/logo.png" 
            alt="SmartQueue Logo" 
            style={logoImgStyle} 
            onError={(e) => { e.target.style.display = 'none'; }} 
          />
        </div>

        <h1 style={logoTextStyle}>STAFF<span style={{ color: '#66FCF1' }}>PORTAL</span></h1>
        <p style={taglineStyle}>ENTER YOUR CREDENTIALS TO MANAGE THE QUEUE</p>

        {error && <div style={errorStyle}>{error}</div>}

        <form onSubmit={handleLogin} style={formStyle}>
          <div style={inputGroupStyle}>
            <label style={labelStyle}>ADMINISTRATOR EMAIL</label>
            <input 
              required 
              type="email" 
              placeholder="name@salon.com" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              style={{...inputStyle, borderColor: error ? '#FF4C4C' : '#222'}}
              className="admin-input"
            />
          </div>

          <div style={inputGroupStyle}>
            <label style={labelStyle}>SECURE PASSWORD</label>
            <input 
              required 
              type="password" 
              placeholder="••••••••" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              style={{...inputStyle, borderColor: error ? '#FF4C4C' : '#222'}}
              className="admin-input"
            />
          </div>

          <button 
            type="submit" 
            disabled={loading} 
            className="glow-btn-primary" 
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
          >
            {loading ? (
              <>
                <div className="spinner"></div>
                <span>AUTHENTICATING...</span>
              </>
            ) : (
              'ACCESS DASHBOARD'
            )}
          </button>
        </form>

        <div style={footerLinkSection}>
          <p style={{ margin: '0 0 12px 0' }}>
            <span onClick={() => navigate('/forgot-password')} style={forgotPasswordLinkStyle}>
              Forgot Password?
            </span>
          </p>
          <p style={{ color: '#45A29E', fontSize: '12px', margin: 0 }}>
            New Partner? <span onClick={() => navigate('/create-salon')} style={registerLinkStyle}>Register your Salon</span>
          </p>
        </div>
      </div>

      <p style={bottomSecurityNote}>● ENCRYPTED SESSION ACTIVE</p>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-7px); }
          40%, 80% { transform: translateX(7px); }
        }

        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        .spinner {
          width: 18px;
          height: 18px;
          border: 2px solid rgba(0, 0, 0, 0.1);
          border-top: 2px solid #000;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        .shake { animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both; }

        .admin-input:focus {
            border-color: #66FCF1 !important;
            background: #1a1a1a !important;
            box-shadow: 0 0 15px rgba(102, 252, 241, 0.1);
        }

        .glow-btn-primary { 
            background: #66FCF1; color: #000; border: none; padding: 20px;
            border-radius: 16px; font-weight: 900; cursor: pointer; 
            transition: 0.3s; letter-spacing: 1.5px; text-transform: uppercase;
        }
        .glow-btn-primary:hover { 
            transform: translateY(-3px); 
            box-shadow: 0 10px 30px rgba(102, 252, 241, 0.3); 
        }
        .glow-btn-primary:disabled {
            opacity: 0.8;
            cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}

// --- STYLES ---
const containerStyle = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0B0C10', padding: '20px' };
const cardContainerStyle = { width: '100%', maxWidth: '420px', textAlign: 'center', padding: '60px 40px', background: '#111418', border: '1px solid #1f2833', borderRadius: '40px', position: 'relative', boxShadow: '0 40px 100px rgba(0,0,0,0.8)', animation: 'fadeIn 0.8s ease-out' };

const logoWrapperStyle = { 
  width: '90px', 
  height: '90px', 
  margin: '0 auto 25px auto', 
  display: 'flex', 
  alignItems: 'center', 
  justifyContent: 'center',
  borderRadius: '24px',
  background: 'rgba(102, 252, 241, 0.03)',
  border: '1px solid rgba(102, 252, 241, 0.15)',
  boxShadow: '0 0 20px rgba(0, 0, 0, 0.2)',
  position: 'relative',
  overflow: 'hidden'
};

const logoImgStyle = { 
  width: '65%', 
  height: '65%', 
  objectFit: 'contain',
  filter: 'drop-shadow(0 0 8px rgba(102, 252, 241, 0.4))'
};

const logoTextStyle = { color: '#fff', fontSize: '2.2rem', fontWeight: '900', margin: 0, letterSpacing: '-1.5px' };
const taglineStyle = { color: '#45A29E', fontSize: '10px', marginBottom: '40px', letterSpacing: '2px', fontWeight: 'bold' };
const backArrowStyle = { position: 'absolute', top: '35px', left: '40px', background: 'none', border: 'none', color: '#45A29E', fontSize: '10px', fontWeight: '800', cursor: 'pointer' };
const formStyle = { display: 'flex', flexDirection: 'column', gap: '20px' };
const inputGroupStyle = { textAlign: 'left' };
const labelStyle = { color: '#66FCF1', fontSize: '9px', fontWeight: '900', letterSpacing: '2px', marginBottom: '10px', display: 'block' };
const inputStyle = { width: '100%', padding: '18px', borderRadius: '14px', background: '#161616', border: '1px solid #222', color: '#fff', fontSize: '15px', outline: 'none', transition: '0.3s' };
const errorStyle = { background: 'rgba(255, 76, 76, 0.1)', color: '#FF4C4C', padding: '15px', borderRadius: '14px', fontSize: '12px', marginBottom: '25px', border: '1px solid rgba(255, 76, 76, 0.2)', fontWeight: 'bold' };
const footerLinkSection = { marginTop: '30px', paddingTop: '25px', borderTop: '1px solid rgba(255,255,255,0.03)' };
const registerLinkStyle = { color: '#66FCF1', fontWeight: '900', textDecoration: 'underline', marginLeft: '5px', cursor: 'pointer' };
const forgotPasswordLinkStyle = { color: '#45A29E', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' };
const bottomSecurityNote = { marginTop: '30px', color: '#1f2833', fontSize: '9px', letterSpacing: '2px', fontWeight: 'bold' };