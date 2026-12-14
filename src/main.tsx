import { render } from 'preact';
import '../lib/remix-icons/remixicon.css';
import './styles/tokens.css';
import './styles/shell.css';
import './styles/window.css';
import './styles/apps.css';
import { App } from './App';

if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  console.warn('Popover API not natively supported in this browser.');
}

render(<App />, document.getElementById('root')!);
