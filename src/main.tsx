import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/sora'
import App from './App'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Elemento raiz não encontrado')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
