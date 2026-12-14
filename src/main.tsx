import { render } from 'preact';
import '../lib/remix-icons/remixicon.css';
import '../styles/theme.css';
import '../styles/fonts.css';
import '../styles/appmenu.css';
import '../ui/styles/controls.css';
import '../ui/styles/widgets.css';
import '../ui/styles/window.css';
import '../ui/components/switcher.css';
import './styles/tokens.css';
import './styles/shell.css';
import './styles/window.css';
import './styles/apps.css';
import './styles/desktop-ui.css';
import './styles/states.css';
import './styles/about.css';
import './styles/controls.css';
import { App } from './App';

if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  console.warn('Popover API not natively supported in this browser.');
}

render(<App />, document.getElementById('root')!);
