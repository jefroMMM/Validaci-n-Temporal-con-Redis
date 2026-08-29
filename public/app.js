const requestForm = document.querySelector('#request-form');
const verifyForm = document.querySelector('#verify-form');
const requestPanel = document.querySelector('#request-panel');
const verifyPanel = document.querySelector('#verify-panel');
const emailInput = document.querySelector('#email');
const otpInput = document.querySelector('#otp');
const emailDisplay = document.querySelector('#email-display');
const message = document.querySelector('#message');
const timer = document.querySelector('#timer');
const timerText = document.querySelector('#timer-text');
const stepVerify = document.querySelector('#step-verify');
const restartButton = document.querySelector('#restart-button');

let activeEmail = '';
let countdownHandle;

function showMessage(text, kind) {
  message.textContent = text;
  message.className = `message ${kind}`;
  message.hidden = false;
}

function clearMessage() {
  message.hidden = true;
  message.textContent = '';
}

function setBusy(button, busy) {
  button.disabled = busy;
  button.setAttribute('aria-busy', String(busy));
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({ message: 'No fue posible procesar la respuesta.' }));
  return { response, payload };
}

function startCountdown(seconds) {
  window.clearInterval(countdownHandle);
  let remaining = seconds;
  timer.classList.remove('expired');
  timerText.textContent = `Vigente por ${remaining} segundos`;
  countdownHandle = window.setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      window.clearInterval(countdownHandle);
      timer.classList.add('expired');
      timerText.textContent = 'El código puede haber caducado';
      return;
    }
    timerText.textContent = `Vigente por ${remaining} segundos`;
  }, 1000);
}

requestForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();
  const button = document.querySelector('#request-button');
  setBusy(button, true);
  try {
    const email = emailInput.value.trim();
    const { response, payload } = await postJson('/api/otp/request', { email });
    if (!response.ok) {
      showMessage(payload.message, 'error');
      return;
    }
    activeEmail = email.toLowerCase();
    emailDisplay.textContent = activeEmail;
    requestPanel.hidden = true;
    verifyPanel.hidden = false;
    stepVerify.classList.add('active');
    startCountdown(payload.expiresInSeconds || 60);
    showMessage(payload.message, 'success');
    otpInput.focus();
  } catch {
    showMessage('No fue posible conectar con el servidor.', 'error');
  } finally {
    setBusy(button, false);
  }
});

verifyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();
  const button = document.querySelector('#verify-button');
  setBusy(button, true);
  try {
    const { response, payload } = await postJson('/api/otp/validate', {
      email: activeEmail,
      otp: otpInput.value.trim(),
    });
    showMessage(payload.message, response.ok ? 'success' : 'error');
    if (response.ok) {
      window.clearInterval(countdownHandle);
      timer.classList.add('expired');
      timerText.textContent = 'Código consumido y eliminado';
      otpInput.value = '';
    }
  } catch {
    showMessage('No fue posible conectar con el servidor.', 'error');
  } finally {
    setBusy(button, false);
  }
});

otpInput.addEventListener('input', () => {
  otpInput.value = otpInput.value.replace(/\D/g, '').slice(0, 6);
});

restartButton.addEventListener('click', () => {
  window.clearInterval(countdownHandle);
  verifyPanel.hidden = true;
  requestPanel.hidden = false;
  stepVerify.classList.remove('active');
  otpInput.value = '';
  clearMessage();
  emailInput.focus();
});
