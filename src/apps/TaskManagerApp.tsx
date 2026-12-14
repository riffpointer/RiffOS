import { launchTaskManager } from '../../apps/taskManager/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchTaskManager(wm));
