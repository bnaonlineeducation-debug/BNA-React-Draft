import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import StudentPortal from '../../src/pages/StudentPortal.jsx';
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={[window.__TEST_ROUTE__||'/account/student']}><StudentPortal/></MemoryRouter>);
