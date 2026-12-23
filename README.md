# PlanFlow CRM

Interactive real-estate selector (facade -> floor plan -> individual apartment layout) combined with a visual vector map editor and a live SQLite Sales CRM.

## Key Modules
- **3-Step Buyer Showcase**: Full-viewport photorealistic building facade with interactive floor bands -> white architectural CAD floor plan -> individual apartment layout, room breakdown, key-plan, and pre-filled booking modal.
- **Visual Map Editor**: Multi-level artboards, custom image upload, interactive SVG polygon/rectangle/pin drawing with draggable vertices, layer management, and 1-to-1 CRM unit linking.
- **Sales CRM Kanban**: 5-stage pipeline (`New -> Viewing -> Reserved -> Contract -> Paid`) with drag-and-drop and automatic apartment status synchronization across all plans.
- **Chessboard & Analytics**: Developer chessboard by floor, instant unit status switching, and live sales KPIs.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Lucide Icons
- **Backend**: Node.js 24 (`node:http` + built-in `node:sqlite`)

## Run Locally
```bash
npm install
npm run server   # Starts SQLite API on http://127.0.0.1:4180
npm run dev      # Starts frontend on http://localhost:5174
```
