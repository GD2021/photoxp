/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import { UploadIcon, MagicWandIcon, BatchIcon } from './icons';

interface StartScreenProps {
  onFileSelect: (files: FileList | null) => void;
  onModeSelect: (mode: 'batch') => void;
}

const StartScreen: React.FC<StartScreenProps> = ({ onFileSelect, onModeSelect }) => {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFileSelect(e.target.files);
  };

  return (
    <div className="w-full max-w-5xl mx-auto text-center p-8 transition-all duration-300 rounded-2xl">
      <div className="flex flex-col items-center gap-6 animate-fade-in">
        <h1 className="text-5xl font-extrabold tracking-tight text-gray-100 sm:text-6xl md:text-7xl">
          AI 赋能的照片编辑, <span className="text-blue-400">化繁为简</span>。
        </h1>
        <p className="max-w-3xl text-lg text-gray-400 md:text-xl">
          选择一个工作流程。使用强大的 AI 修饰工具编辑单张图片，或使用自定义设置处理整批照片。
        </p>
        
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-4xl">
            {/* Single Image Editor Card */}
            <div className="bg-black/20 p-8 rounded-lg border border-gray-700/50 flex flex-col items-center text-center transition-all duration-300 hover:border-blue-500/50 hover:shadow-2xl hover:shadow-blue-500/10">
                <div className="flex items-center justify-center w-16 h-16 bg-gray-700 rounded-full mb-5">
                   <MagicWandIcon className="w-8 h-8 text-blue-400" />
                </div>
                <h2 className="text-2xl font-bold text-gray-100">单张图片编辑器</h2>
                <p className="mt-2 text-gray-400 flex-grow">使用 AI 精确地对单张图片进行修饰、调整、添加滤镜和裁剪。</p>
                <label htmlFor="image-upload-start" className="mt-8 relative inline-flex items-center justify-center px-8 py-4 text-lg font-bold text-white bg-blue-600 rounded-full cursor-pointer group hover:bg-blue-500 transition-colors">
                    <UploadIcon className="w-6 h-6 mr-3" />
                    上传一张图片
                </label>
                <input id="image-upload-start" type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
            </div>

            {/* Batch Processor Card */}
            <div className="bg-black/20 p-8 rounded-lg border border-gray-700/50 flex flex-col items-center text-center transition-all duration-300 hover:border-cyan-500/50 hover:shadow-2xl hover:shadow-cyan-500/10">
                <div className="flex items-center justify-center w-16 h-16 bg-gray-700 rounded-full mb-5">
                   <BatchIcon className="w-8 h-8 text-cyan-400" />
                </div>
                <h2 className="text-2xl font-bold text-gray-100">批量处理器</h2>
                <p className="mt-2 text-gray-400 flex-grow">使用相同的设置快速调整、填充和转换多张图片。</p>
                <button onClick={() => onModeSelect('batch')} className="mt-8 relative inline-flex items-center justify-center px-8 py-4 text-lg font-bold text-white bg-cyan-600 rounded-full cursor-pointer group hover:bg-cyan-500 transition-colors">
                    处理一批图片
                </button>
            </div>
        </div>

      </div>
    </div>
  );
};

export default StartScreen;