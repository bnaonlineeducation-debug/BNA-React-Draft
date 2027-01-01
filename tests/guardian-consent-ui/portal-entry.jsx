import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import TeacherPortal from '../../src/pages/TeacherPortal.jsx';
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/account/teacher']}><TeacherPortal/></MemoryRouter>);
