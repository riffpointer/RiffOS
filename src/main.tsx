import { render } from 'preact';
import '../lib/remix-icons/remixicon.css';
import './legacy/styles/theme.css';
import './legacy/styles/fonts.css';
import './legacy/styles/appmenu.css';
import './legacy/ui/styles/controls.css';
import './legacy/ui/styles/widgets.css';
import './legacy/ui/styles/window.css';
import './legacy/ui/components/switcher.css';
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
