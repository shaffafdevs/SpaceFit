const message = document.getElementById('status-message');

async function checkArSupport() {
  const supported = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar');
  message.textContent = supported ? 'AR is ready!' : 'AR is not available on this device.';
}

checkArSupport();
