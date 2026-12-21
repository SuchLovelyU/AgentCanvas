import { initial } from '../shared/space';
import { createRoot } from 'react-dom/client';

import '@xyflow/react/dist/style.css';
import './style.css';
import { App } from './App';
const root = createRoot(document.getElementById('root')!);
window.studio
  .load()
  .then((saved) => root.render(<App start={saved ?? initial()} />))
  .catch(() =>
    root.render(
      <p role="alert">无法读取工作区。请检查用户数据目录中的 studio-v1.json，原文件已保留。</p>,
    ),
  );
