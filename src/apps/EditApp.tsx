import { launchEdit } from '../legacy/apps/edit/index.js';
import { hostedApp, appPath } from './hostedApp';

export default hostedApp((wm, args) => launchEdit(wm, appPath(args)));
