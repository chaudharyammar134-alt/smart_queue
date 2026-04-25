import React from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';

function PolicyLayout({ title, intro, sections }) {
  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <Link to="/" style={backLinkStyle}>
          {'<- Back to SmartQueue'}
        </Link>
        <h1 style={titleStyle}>{title}</h1>
        <p style={introStyle}>{intro}</p>

        <div style={sectionWrapStyle}>
          {sections.map((section) => (
            <section key={section.heading} style={sectionStyle}>
              <h2 style={headingStyle}>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} style={paragraphStyle}>
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        <SiteFooter />
      </div>
    </div>
  );
}

export function ContactUsPage() {
  return (
    <PolicyLayout
      title="Contact Us"
      intro="For support with bookings, queue-hold payments, refunds, or salon onboarding, reach out to the SmartQueue support team."
      sections={[
        {
          heading: 'Support Channels',
          paragraphs: [
            'Email: support@smartqueue.app',
            'Phone: +91 98765 43210',
            'Business Hours: Monday to Saturday, 9:00 AM to 7:00 PM IST',
          ],
        },
        {
          heading: 'Business Address',
          paragraphs: [
            'SmartQueue Support',
            'Bengaluru, Karnataka, India',
          ],
        },
      ]}
    />
  );
}

export function PricingPage() {
  return (
    <PolicyLayout
      title="Pricing Details"
      intro="SmartQueue collects a queue-hold fee before confirming a customer spot in the salon queue."
      sections={[
        {
          heading: 'Queue Hold Fee',
          paragraphs: [
            'Current queue hold fee: Rs. 99 per booking.',
            'The queue hold fee is collected online through Razorpay before a customer receives a token and queue position.',
          ],
        },
        {
          heading: 'Salon Service Charges',
          paragraphs: [
            'Salon service prices are determined by the salon partner and are charged separately at the salon unless explicitly listed in the booking flow.',
            'SmartQueue currently displays estimated service duration, not final service billing.',
          ],
        },
      ]}
    />
  );
}

export function PrivacyPolicyPage() {
  return (
    <PolicyLayout
      title="Privacy Policy"
      intro="This Privacy Policy explains how SmartQueue collects and uses booking, payment, and account information."
      sections={[
        {
          heading: 'Information We Collect',
          paragraphs: [
            'We collect customer information such as name, email address, phone number, selected services, and queue activity.',
            'For payments, Razorpay processes the payment transaction. SmartQueue stores limited payment metadata such as payment status, payment reference, and order identifiers.',
          ],
        },
        {
          heading: 'How We Use Information',
          paragraphs: [
            'We use booking data to manage salon queues, show booking status, and help salon staff serve customers in order.',
            'We use payment information to confirm queue-hold payments, support refunds, and resolve payment disputes.',
          ],
        },
        {
          heading: 'Data Sharing',
          paragraphs: [
            'Customer booking details are shared with the selected salon partner to provide the booked services.',
            'Payment processing is handled through Razorpay as our payment service provider.',
          ],
        },
        {
          heading: 'Data Security',
          paragraphs: [
            'We use Firebase and secure payment integrations to protect stored booking and payment records.',
            'If you want your information removed or updated, contact support using the details on the Contact Us page.',
          ],
        },
      ]}
    />
  );
}

export function TermsPage() {
  return (
    <PolicyLayout
      title="Terms and Conditions"
      intro="By using SmartQueue, you agree to the following service terms."
      sections={[
        {
          heading: 'Use of Service',
          paragraphs: [
            'SmartQueue is a digital booking and queue-management platform for salon customers and salon partners.',
            'Customers must provide accurate booking details and valid contact information.',
          ],
        },
        {
          heading: 'Queue Hold Payment',
          paragraphs: [
            'A booking is confirmed only after the queue-hold fee is paid successfully.',
            'SmartQueue may cancel unpaid or incomplete bookings without confirming a queue position.',
          ],
        },
        {
          heading: 'Salon Partner Responsibility',
          paragraphs: [
            'Salon partners are responsible for service fulfillment, pricing at the salon, and customer service at the service location.',
            'SmartQueue manages booking flow and payment confirmation for queue holds but does not guarantee the quality of services provided by a salon partner.',
          ],
        },
        {
          heading: 'Changes and Support',
          paragraphs: [
            'We may update these terms as the product evolves. Continued use of the platform means you accept the latest version.',
            'For disputes, refunds, or support, please contact us through the Contact Us page.',
          ],
        },
      ]}
    />
  );
}

export function ShippingPolicyPage() {
  return (
    <PolicyLayout
      title="Shipping Policy"
      intro="SmartQueue is a digital-only service used for appointment and queue management."
      sections={[
        {
          heading: 'No Physical Shipping',
          paragraphs: [
            'SmartQueue does not ship physical products.',
            'All bookings, tokens, queue updates, and payment confirmations are delivered digitally through the website.',
          ],
        },
        {
          heading: 'Digital Fulfillment',
          paragraphs: [
            'After successful payment, the customer receives a digital queue token and queue position through the SmartQueue application.',
            'Salon services are fulfilled in person at the selected salon location.',
          ],
        },
      ]}
    />
  );
}

export function RefundPolicyPage() {
  return (
    <PolicyLayout
      title="Cancellation and Refunds"
      intro="This policy explains when a queue-hold payment can be cancelled or refunded."
      sections={[
        {
          heading: 'Cancellation Before Service',
          paragraphs: [
            'Customers may request cancellation before the salon marks the booking as serving.',
            'If a booking is cancelled before service starts, the queue-hold fee may be refunded after review.',
          ],
        },
        {
          heading: 'Refund Processing',
          paragraphs: [
            'Approved refunds are processed back to the original payment method through Razorpay.',
            'Refunds may take 5 to 7 business days to appear, depending on the customer bank or payment method.',
          ],
        },
        {
          heading: 'Non-Refundable Situations',
          paragraphs: [
            'Once the salon has started serving the customer, the queue-hold fee is generally non-refundable.',
            'Refunds may also be declined in cases of policy abuse, duplicate disputes, or completed service sessions.',
          ],
        },
      ]}
    />
  );
}

const pageStyle = {
  minHeight: '100vh',
  background: '#0B0C10',
  padding: '32px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const cardStyle = {
  width: 'min(100%, 920px)',
  background: 'linear-gradient(145deg, rgba(17, 20, 24, 0.98), rgba(10, 13, 17, 0.98))',
  border: '1px solid #1f2833',
  borderRadius: '32px',
  padding: '48px',
  boxShadow: '0 35px 90px -30px rgba(0, 0, 0, 0.75)',
};

const backLinkStyle = {
  color: '#45A29E',
  textDecoration: 'none',
  fontSize: '12px',
  fontWeight: '800',
  letterSpacing: '1px',
};

const titleStyle = {
  color: '#fff',
  fontSize: 'clamp(2rem, 4vw, 3.5rem)',
  margin: '20px 0 14px 0',
  fontWeight: '900',
};

const introStyle = {
  color: '#66FCF1',
  fontSize: '15px',
  lineHeight: 1.7,
  marginBottom: '30px',
};

const sectionWrapStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '18px',
};

const sectionStyle = {
  background: '#111820',
  border: '1px solid rgba(102, 252, 241, 0.08)',
  borderRadius: '22px',
  padding: '22px 24px',
};

const headingStyle = {
  color: '#fff',
  fontSize: '18px',
  margin: '0 0 12px 0',
  fontWeight: '800',
};

const paragraphStyle = {
  color: '#AEB8C2',
  fontSize: '14px',
  lineHeight: 1.75,
  margin: '0 0 10px 0',
};
