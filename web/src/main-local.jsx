import { render } from 'preact';
import './styles/base.css';
import './styles/ui.css';
import './styles/layout.css';
import './styles/views.css';
import * as adapter from './api/local.js';
import { App } from './app.jsx';
import { boot, setAdapter } from './lib/store.js';

setAdapter(adapter);
boot();
render(<App />, document.getElementById('app'));
