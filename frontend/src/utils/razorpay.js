const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;

// Load the Razorpay checkout script once
export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('Could not load the payment gateway. Check your internet and try again.'));
    };
    document.body.appendChild(s);
  });
  return loading;
};