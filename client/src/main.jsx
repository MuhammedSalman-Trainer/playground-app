import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import Playground from './Playground'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastContainer position="top-right" autoClose={3000} theme="dark" newestOnTop />
      <Routes>
        <Route path="/" element={<Playground />} />
        <Route path="/share/:shareId" element={<Playground />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
