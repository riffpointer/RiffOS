import { launchAssistant } from '../legacy/apps/assistant/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchAssistant(wm));
