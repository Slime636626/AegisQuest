import './styles/theme.css';
import { mountChildLauncher } from './app';

const root = document.getElementById('app');
if (root) {
  mountChildLauncher(root);
}
