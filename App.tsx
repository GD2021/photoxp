/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import Header from './components/Header';
import BatchProcessor from './components/BatchProcessor';

const App: React.FC = () => {
  const [key, setKey] = React.useState(Date.now());

  const handleReset = () => {
    // 通过更改 key 来重新挂载 BatchProcessor 组件，从而重置其所有状态
    if (window.confirm('您确定要清除所有图片和设置吗？')) {
        setKey(Date.now());
    }
  };

  return (
    <div className="min-h-screen text-gray-100 flex flex-col">
      <Header onLogoClick={handleReset}/>
      <main className="flex-grow w-full max-w-full px-4 md:px-8 flex justify-center items-start py-8">
        <BatchProcessor key={key} />
      </main>
    </div>
  );
};

export default App;