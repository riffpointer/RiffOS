import { launchFileManager } from '../legacy/apps/fileManager/index.js';
import { hostedApp, appPath } from './hostedApp';

export default hostedApp((wm, args) => launchFileManager(wm, appPath(args)));
