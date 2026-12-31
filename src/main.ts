import './ui/styles.css';
import { boot } from './app/app';

const canvas = document.getElementById('arena-canvas');
const uiRoot = document.getElementById('ui-root');

if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
  throw new Error('Boot markup is missing #arena-canvas or #ui-root.');
}

boot({ canvas, uiRoot });
