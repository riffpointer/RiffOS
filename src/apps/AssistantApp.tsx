import { launchAssistant } from '../../apps/assistant/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchAssistant(wm));
