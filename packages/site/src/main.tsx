import { render } from 'preact';
import 'virtual:tokens.css';
import './styles/layout.css';
import './styles/base.css';
import './components/recipe-details.tsx';
import site from '../site.config.json';
import { Home } from './screens/home/home.tsx';

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
render(<Home siteName={site.name} />, root);
