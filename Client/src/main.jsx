import '@fontsource-variable/geist';
// import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from "react-redux";

import './index.css'
import './theme.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
 <Provider store={store}>
  <App />
</Provider>
)
import { store } from "./redux/store";