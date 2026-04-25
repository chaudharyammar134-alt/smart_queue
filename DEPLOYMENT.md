# SmartQueue Deployment Guide

This project is ready to be deployed with:

- Frontend: Vercel
- Backend: Render

These platforms match the current Vite frontend and Express backend setup.

## 1. Deploy the Backend on Render

Official docs:
- [Render Web Services](https://render.com/docs/web-services)
- [Render Environment Variables](https://render.com/docs/environment-variables)

Steps:

1. Push this project to GitHub.
2. Create a new Render Web Service from the repository.
3. Set `backend` as the root directory.
4. Use:
   - Build command: `npm install`
   - Start command: `npm start`
5. Add the environment variables from `backend/.env`:
   - `PORT=10000`
   - `NODE_ENV=production`
   - `ADMIN_PASSWORD`
   - `JWT_SECRET`
   - `FIREBASE_DATABASE_URL`
   - `FIREBASE_SERVICE_ACCOUNT_JSON`
     or the split values `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `HOLD_FEE_INR`
   - `FRONTEND_ORIGIN=https://your-frontend-domain.vercel.app`
6. After deploy, copy the public backend URL, for example:
   - `https://smartqueue-backend.onrender.com`

## 2. Deploy the Frontend on Vercel

Official docs:
- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)

Steps:

1. Create a new Vercel project from the same GitHub repository.
2. Set `frontend` as the root directory.
3. Framework preset: `Vite`
4. Build command: `npm run build`
5. Output directory: `dist`
6. Add this environment variable:
   - `VITE_API_BASE_URL=https://your-render-backend-url`
7. Keep `frontend/vercel.json` in the project so direct route visits like `/admin-login` and `/admin-dashboard` resolve to the Vite app correctly.
8. Deploy and copy the frontend public URL.

## 3. Razorpay Website Verification Checklist

Razorpay docs:
- [Business Website Details](https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details/)

Razorpay asks for these live public pages:

- Pricing details
- Contact us
- Terms and conditions
- Privacy policy
- Cancellation and refunds
- Shipping policy

These routes are already added in the frontend:

- `/pricing`
- `/contact-us`
- `/terms-and-conditions`
- `/privacy-policy`
- `/cancellation-and-refunds`
- `/shipping-policy`

Example:

- `https://your-site.vercel.app/pricing`
- `https://your-site.vercel.app/privacy-policy`

## 4. Firebase Notes

Make sure your Firebase project is configured for production:

- Realtime Database enabled
- Authentication → Email/Password enabled
- Correct database rules
- Backend Firebase admin credentials added through Render environment variables, not from a committed JSON file

Do not upload `serviceAccountKey.json`, `backend/.env`, or `frontend/.env` into GitHub. This project now supports a secret-managed deployment setup.
