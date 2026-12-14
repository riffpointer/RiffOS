import { launchTaskManager } from '../legacy/apps/taskManager/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchTaskManager(wm));
