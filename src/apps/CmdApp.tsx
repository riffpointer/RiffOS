import { launchCommandPrompt } from '../legacy/apps/cmd/index.js';
import { hostedApp } from './hostedApp';

export default hostedApp((wm, args) => launchCommandPrompt(wm, args && typeof args === 'object' && 'filePath' in args ? { scriptPath: args.filePath } : args));
