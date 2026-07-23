import React, { useState, useRef } from 'react';
import { AppState } from './types';
import { INITIAL_STATE } from './constants';
import { ControlPanel } from './components/ControlPanel';
import { PreviewArea } from './components/PreviewArea';

export default function App() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const previewRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-900 font-sans antialiased">
      {/* LEFT 30%: Control Panel Sidebar */}
      <div className="w-[320px] sm:w-[350px] lg:w-[32%] xl:w-[30%] shrink-0 h-full overflow-hidden">
        <ControlPanel
          state={state}
          setState={setState}
          previewRef={previewRef}
        />
      </div>

      {/* RIGHT 70%: Interactive Preview Area */}
      <div className="flex-1 h-full overflow-auto bg-slate-200/80 custom-scrollbar">
        <PreviewArea
          state={state}
          previewRef={previewRef}
        />
      </div>
    </div>
  );
}
