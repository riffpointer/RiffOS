import { launchControlPanel } from '../../apps/controlPanel/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchControlPanel(wm));
