if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
    .catch(() => {});
}

const actionRow = document.createElement('div');

actionRow.style.cssText = `
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 12px 0;
`;

const target =
  document.querySelector('.filters-wrap') ||
  document.querySelector('main') ||
  document.body;

const helpButton =
  document.querySelector('.floating-help-btn');

if (helpButton) {
  helpButton.style.setProperty(
    'position', 'static', 'important'
  );
  helpButton.style.margin = '0';
  helpButton.style.flex = '1';
  actionRow.appendChild(helpButton);
  target.prepend(actionRow);
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();

  const button = document.createElement('button');

  button.textContent = 'Install app';
  button.type = 'button';
  button.className = 'btn';

  button.style.cssText = `
    flex: 1;
    background: #184635;
    color: white;
    border: none;
    border-radius: 12px;
    padding: 12px 16px;
    cursor: pointer;
    font-weight: 700;
  `;

  button.onclick = async () => {
    await e.prompt();
    button.remove();
  };

  actionRow.prepend(button);
  if (!actionRow.isConnected) {
    target.prepend(actionRow);
  }
}, { once: true });