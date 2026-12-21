import { useState } from 'react';
import { Workflow, Plus, Search, LayoutGrid, ChevronDown, Lock } from 'lucide-react';
import { Brand, Toggle, Sidebar } from './ui';
import { example } from '../shared/model';
import { produce } from 'immer';
import { insert, type Edit } from '../shared/graph';
import { Canvas } from './Canvas';
export function App() {
  const [hide, set] = useState(false);
  const [flow, setFlow] = useState(example);
  const edit: Edit = (fn) => setFlow(produce(fn));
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
            <button onClick={() => edit((d) => insert(d, crypto.randomUUID(), { x: 404, y: 144 }))}>
              <Plus />
              添加节点
            </button>
          </div>
          <div className="stage">
            <Canvas flow={flow} edit={edit} />
            <div className="composer glass">
              <textarea
                aria-label="全局任务"
                value={flow.task}
                onChange={(e) => {
                  const t = e.target.value;
                  edit((d) => {
                    d.task = t;
                  });
                }}
              />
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
