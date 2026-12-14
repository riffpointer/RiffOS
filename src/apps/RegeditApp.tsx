import { launchRegistryEditor } from '../../apps/regedit/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm) => launchRegistryEditor(wm));
