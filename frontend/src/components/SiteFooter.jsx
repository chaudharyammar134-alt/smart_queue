import React from 'react';
import { Link } from 'react-router-dom';

const footerLinks = [
  { to: '/pricing', label: 'Pricing' },
  { to: '/contact-us', label: 'Contact Us' },
  { to: '/privacy-policy', label: 'Privacy Policy' },
  { to: '/terms-and-conditions', label: 'Terms & Conditions' },
  { to: '/shipping-policy', label: 'Shipping Policy' },
  { to: '/cancellation-and-refunds', label: 'Cancellation & Refunds' },
];

export default function SiteFooter() {
  return (
    <footer style={footerStyle}>
      <p style={brandStyle}>SmartQueue</p>
      <div style={linkWrapStyle}>
        {footerLinks.map((link) => (
          <Link key={link.to} to={link.to} style={linkStyle}>
            {link.label}
          </Link>
        ))}
      </div>
    </footer>
  );
}

const footerStyle = {
  marginTop: '38px',
  paddingTop: '22px',
  borderTop: '1px solid rgba(102, 252, 241, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
};

const brandStyle = {
  margin: 0,
  color: '#45A29E',
  fontSize: '11px',
  fontWeight: '700',
  letterSpacing: '1px',
  textTransform: 'uppercase',
};

const linkWrapStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px 18px',
  justifyContent: 'center',
};

const linkStyle = {
  color: '#66FCF1',
  fontSize: '11px',
  textDecoration: 'none',
  opacity: 0.9,
};
