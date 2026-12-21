import { useState } from 'react';
import { Workflow, Plus, Search, LayoutGrid, ChevronDown, Lock } from 'lucide-react';
import { Brand, Toggle, Sidebar } from './ui';
import { example } from '../shared/model';
import { Canvas } from './Canvas';
export function App() {
  const [hide, set] = useState(false);
  const [flow] = useState(example);
  return (
    <>
      <Brand />
      <main>
        {!hide && (
          <Sidebar>
            <button disabled>
              <Plus />
              新建流水线
            </button>
            <button disabled>
              <Search />
              搜索
            </button>
            <button disabled>
              <LayoutGrid />
              节点库
            </button>
            <small className="legend">流水线</small>
            <button className="selected">
              <ChevronDown />
              <Workflow />
              {flow.name}
            </button>
          </Sidebar>
        )}
        <section>
          <div className="bar row">
            <Toggle click={() => set(!hide)} />
            <b>{flow.name}</b>
            <small>{flow.nodes.length} 个节点</small>
            <i />
            <small>本地草稿</small>
          </div>
          <div className="stage">
            <Canvas flow={flow} />
            <div className="composer glass">
              <textarea aria-label="全局任务" defaultValue={flow.task} />
              <small className="row">
                <Lock />
                无文件访问
              </small>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
