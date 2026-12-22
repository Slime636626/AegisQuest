import './styles/theme.css';
import { mountParentApp } from './app';

const root = document.getElementById('app');
if (root) {
  mountParentApp(root);
}
