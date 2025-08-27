/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useCallback, useMemo } from 'react';
import Spinner from './Spinner';
import { UploadIcon, CloseIcon, RotateIcon } from './icons';

declare var JSZip: any;

interface ImageFile {
  id: string;
  file: File;
  originalUrl: string;
  processedUrl: string | null;
  error: string | null;
  isProcessing: boolean;
}

type ResizeMode = 'fit' | 'stretch' | 'pad';
type Rotation = 0 | 90 | 180 | 270;

interface Settings {
  resizeMode: ResizeMode;
  width: number;
  height: number;
  padSize: number;
  rotation: Rotation;
  backgroundColor: string;
  format: 'image/png' | 'image/jpeg';
  jpegQuality: number;
}

const processImage = (imageFile: ImageFile, settings: Settings): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = imageFile.originalUrl;
        // img.crossOrigin = 'anonymous'; // Removed: Causes issues with Object URLs
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error('无法获取画布上下文。'));

            let scaledWidth = img.width;
            let scaledHeight = img.height;

            // 1. Calculate scaled dimensions
            if (settings.resizeMode === 'fit') {
                const ratio = Math.min(settings.width / img.width, settings.height / img.height);
                scaledWidth = img.width * ratio;
                scaledHeight = img.height * ratio;
            } else if (settings.resizeMode === 'stretch') {
                scaledWidth = settings.width;
                scaledHeight = settings.height;
            } else if (settings.resizeMode === 'pad') {
                 const ratio = Math.min(settings.padSize / img.width, settings.padSize / img.height);
                scaledWidth = img.width * ratio;
                scaledHeight = img.height * ratio;
            }

            // 2. Determine final canvas size based on rotation
            const radians = settings.rotation * Math.PI / 180;
            const isSideways = settings.rotation === 90 || settings.rotation === 270;
            
            if (settings.resizeMode === 'pad') {
                canvas.width = settings.padSize;
                canvas.height = settings.padSize;
            } else {
                canvas.width = isSideways ? scaledHeight : scaledWidth;
                canvas.height = isSideways ? scaledWidth : scaledHeight;
            }
            
            // 3. Fill background (for 'pad' mode)
            if (settings.resizeMode === 'pad') {
                 if (settings.backgroundColor === 'transparent' && settings.format === 'image/png') {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                } else {
                    ctx.fillStyle = settings.backgroundColor === 'transparent' ? '#FFFFFF' : settings.backgroundColor;
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
            }

            // 4. Transform (rotate and translate) and draw the image
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate(radians);
            ctx.drawImage(img, -scaledWidth / 2, -scaledHeight / 2, scaledWidth, scaledHeight);
            
            if (settings.format === 'image/jpeg') {
                resolve(canvas.toDataURL(settings.format, settings.jpegQuality));
            } else {
                resolve(canvas.toDataURL(settings.format));
            }
        };
        img.onerror = (err) => reject(new Error(`图片加载失败: ${imageFile.file.name}`));
    });
};


const BatchProcessor: React.FC = () => {
  const [images, setImages] = useState<ImageFile[]>([]);
  const [settings, setSettings] = useState<Settings>({
    resizeMode: 'fit',
    width: 1024,
    height: 1024,
    padSize: 1080,
    rotation: 0,
    backgroundColor: '#FFFFFF',
    format: 'image/png',
    jpegQuality: 0.92,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const addFiles = (files: FileList) => {
    const newImages = Array.from(files)
      .filter(file => file.type.startsWith('image/'))
      .map(file => ({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        originalUrl: URL.createObjectURL(file),
        processedUrl: null,
        error: null,
        isProcessing: false,
      }));
    setImages(prev => [...prev, ...newImages]);
  };
  
  const handleRemoveImage = (id: string) => {
    setImages(prev => {
        const imageToRemove = prev.find(img => img.id === id);
        if (imageToRemove) {
            URL.revokeObjectURL(imageToRemove.originalUrl);
            if(imageToRemove.processedUrl) URL.revokeObjectURL(imageToRemove.processedUrl);
        }
        return prev.filter(img => img.id !== id);
    });
  }

  const handleSettingChange = (field: keyof Settings, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };
  
  const handleApplyChanges = async () => {
    if (images.length === 0) return;
    setIsLoading(true);

    const processQueue = images.map(async (image, index) => {
        setLoadingMessage(`正在处理 ${index + 1} / ${images.length}...`);
        setImages(prev => prev.map(img => img.id === image.id ? { ...img, isProcessing: true, error: null } : img));
        try {
            const processedUrl = await processImage(image, settings);
            setImages(prev => prev.map(img => img.id === image.id ? { ...img, processedUrl, isProcessing: false } : img));
        } catch (error) {
            console.error('处理图片失败:', image.file.name, error);
            const errorMessage = error instanceof Error ? error.message : '未知错误';
            setImages(prev => prev.map(img => img.id === image.id ? { ...img, error: errorMessage, isProcessing: false } : img));
        }
    });
    
    await Promise.all(processQueue);
    setIsLoading(false);
    setLoadingMessage('');
  };

  const handleExport = async () => {
    setIsLoading(true);
    setLoadingMessage('正在准备导出...');
    
    // First, ensure all images are processed with current settings
    await handleApplyChanges();
    setLoadingMessage('正在压缩文件...');

    const zip = new JSZip();
    const imagesToExport = images.filter(img => img.processedUrl && !img.error);

    let exportedCount = 0;
    for (const image of imagesToExport) {
        if (image.processedUrl) {
            setLoadingMessage(`正在压缩 ${++exportedCount} / ${imagesToExport.length}...`);
            const response = await fetch(image.processedUrl);
            const blob = await response.blob();
            const fileExtension = settings.format === 'image/jpeg' ? 'jpg' : 'png';
            const fileName = `${image.file.name.split('.').slice(0, -1).join('.')}_processed.${fileExtension}`;
            zip.file(fileName, blob);
        }
    }
    
    if (exportedCount === 0) {
        setIsLoading(false);
        setLoadingMessage('');
        alert("没有可以导出的图片。请先应用更改并检查是否有错误。");
        return;
    }

    zip.generateAsync({ type: 'blob' }).then(content => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(content);
        link.download = 'pixshop_batch_export.zip';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
        setLoadingMessage('');
    });

    setIsLoading(false);
  };
  
  const handleClear = () => {
    if (window.confirm('您确定要清除所有图片吗？')) {
        images.forEach(img => {
            URL.revokeObjectURL(img.originalUrl)
            if (img.processedUrl) URL.revokeObjectURL(img.processedUrl)
        });
        setImages([]);
    }
  };
  
  const canExport = useMemo(() => images.some(img => img.processedUrl && !img.error), [images]);

  if (images.length === 0) {
    return (
       <div 
        className={`w-full max-w-5xl mx-auto text-center p-8 transition-all duration-300 rounded-2xl border-2 flex flex-col items-center justify-center min-h-[60vh] ${isDraggingOver ? 'bg-blue-500/20 border-dashed border-blue-400 scale-105' : 'border-transparent'}`}
        onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
            e.preventDefault();
            setIsDraggingOver(false);
            if(e.dataTransfer.files) addFiles(e.dataTransfer.files);
        }}
        >
        {isDraggingOver ? (
            <div className="animate-fade-in">
                <h2 className="text-4xl font-bold text-blue-300">松开即可添加图片！</h2>
            </div>
        ) : (
            <div className="flex flex-col items-center gap-6 animate-fade-in">
                <h1 className="text-5xl font-extrabold tracking-tight text-gray-100 sm:text-6xl">图片批量处理器</h1>
                <p className="max-w-2xl text-lg text-gray-400">一次性调整、旋转、填充和转换多张图片。快速又简单。</p>
                <div className="mt-6 flex flex-col items-center gap-4">
                    <label htmlFor="batch-upload" className="relative inline-flex items-center justify-center px-10 py-5 text-xl font-bold text-white bg-blue-600 rounded-full cursor-pointer group hover:bg-blue-500 transition-colors">
                        <UploadIcon className="w-6 h-6 mr-3" />
                        上传图片
                    </label>
                    <input id="batch-upload" type="file" multiple className="hidden" accept="image/*" onChange={(e) => e.target.files && addFiles(e.target.files)} />
                    <p className="text-sm text-gray-500">或将文件拖拽至此处</p>
                </div>
            </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-full mx-auto flex flex-col lg:flex-row gap-8 animate-fade-in">
        {isLoading && (
            <div className="fixed inset-0 bg-black/80 z-50 flex flex-col items-center justify-center gap-4 animate-fade-in backdrop-blur-sm">
                <Spinner />
                <p className="text-gray-300 text-lg">{loadingMessage}</p>
            </div>
        )}
      {/* Controls */}
      <div className="w-full lg:w-96 bg-gray-800/80 border border-gray-700/80 rounded-lg p-6 flex-shrink-0 self-start backdrop-blur-sm sticky top-28">
        <h2 className="text-2xl font-bold mb-6 text-center">批量设置</h2>
        
        <div className="space-y-6">
            {/* Resize Mode */}
            <div>
                <h3 className="text-lg font-semibold mb-3">尺寸模式</h3>
                <div className="grid grid-cols-3 gap-2">
                    {(['fit', 'stretch', 'pad'] as ResizeMode[]).map(mode => (
                        <button key={mode} onClick={() => handleSettingChange('resizeMode', mode)} className={`px-3 py-2 rounded-md text-sm font-semibold transition-all ${settings.resizeMode === mode ? 'bg-blue-600 text-white' : 'bg-gray-700/50 hover:bg-gray-600/50'}`}>
                            {{fit: '等比缩放', stretch: '拉伸填充', pad: '填充正方形'}[mode]}
                        </button>
                    ))}
                </div>
            </div>

            {/* Dynamic Inputs for Resize */}
            <div className="animate-fade-in">
                {settings.resizeMode === 'fit' && (
                    <div className="p-3 bg-gray-900/30 rounded-md">
                        <p className="text-sm text-gray-400 mb-2">图片将等比缩放至最大宽度和高度内。</p>
                        <div className="flex items-center gap-2">
                            <input type="number" value={settings.width} onChange={(e) => handleSettingChange('width', Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-gray-700 rounded-md p-2 text-center" aria-label="最大宽度" placeholder="宽度" />
                            <span className="text-gray-400">×</span>
                            <input type="number" value={settings.height} onChange={(e) => handleSettingChange('height', Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-gray-700 rounded-md p-2 text-center" aria-label="最大高度" placeholder="高度"/>
                        </div>
                    </div>
                )}
                {settings.resizeMode === 'stretch' && (
                     <div className="p-3 bg-gray-900/30 rounded-md">
                        <p className="text-sm text-gray-400 mb-2">图片将被强制拉伸到指定尺寸。</p>
                        <div className="flex items-center gap-2">
                            <input type="number" value={settings.width} onChange={(e) => handleSettingChange('width', Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-gray-700 rounded-md p-2 text-center" aria-label="目标宽度" placeholder="宽度" />
                            <span className="text-gray-400">×</span>
                            <input type="number" value={settings.height} onChange={(e) => handleSettingChange('height', Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-gray-700 rounded-md p-2 text-center" aria-label="目标高度" placeholder="高度" />
                        </div>
                    </div>
                )}
                {settings.resizeMode === 'pad' && (
                     <div className="p-3 bg-gray-900/30 rounded-md space-y-3">
                        <div>
                           <p className="text-sm text-gray-400 mb-2">图片将居中放置在正方形画布中。</p>
                           <label className="flex items-center gap-2">
                                <span className="text-gray-300">画布尺寸：</span>
                                <input type="number" value={settings.padSize} onChange={(e) => handleSettingChange('padSize', Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-gray-700 rounded-md p-2 text-center" aria-label="画布尺寸" />
                                <span className="text-gray-400">px</span>
                           </label>
                        </div>
                        <div>
                            <label className="text-gray-300 mb-2 block">背景颜色：</label>
                            <div className="flex items-center gap-2 flex-wrap">
                                {[['#FFFFFF', '白'], ['#000000', '黑'], ['transparent', '透']].map(([value, label]) => (
                                    <button key={value} onClick={() => handleSettingChange('backgroundColor', value)} className={`w-8 h-8 rounded-md border-2 transition-all ${settings.backgroundColor === value ? 'border-blue-500 scale-110' : 'border-gray-600'}`} style={{backgroundColor: value === 'transparent' ? 'rgba(255,255,255,0.1)' : value}} title={label}>
                                      {value === 'transparent' && <div className="w-full h-full bg-cover" style={{backgroundImage: `linear-gradient(45deg, #444 25%, transparent 25%), linear-gradient(-45deg, #444 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #444 75%), linear-gradient(-45deg, transparent 75%, #444 75%)`, backgroundSize: '10px 10px', backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px'}}></div>}
                                    </button>
                                ))}
                                <label htmlFor="custom-color-picker" className="flex items-center gap-2 cursor-pointer p-1 rounded-md hover:bg-gray-700">
                                    <input id="custom-color-picker" type="color" value={settings.backgroundColor} onChange={(e) => handleSettingChange('backgroundColor', e.target.value)} className="w-8 h-8 rounded-md border-none cursor-pointer bg-transparent" aria-label="自定义颜色"/>
                                    <span className="text-sm text-gray-300">自定义</span>
                                </label>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            
            {/* Rotation */}
            <div>
                 <h3 className="text-lg font-semibold mb-3 flex items-center gap-2"><RotateIcon className="w-5 h-5"/> 旋转</h3>
                 <div className="grid grid-cols-4 gap-2">
                    {([0, 90, 180, 270] as Rotation[]).map(angle => (
                        <button key={angle} onClick={() => handleSettingChange('rotation', angle)} className={`px-3 py-2 rounded-md font-semibold transition-all ${settings.rotation === angle ? 'bg-blue-600 text-white' : 'bg-gray-700/50 hover:bg-gray-600/50'}`}>
                           {angle}°
                        </button>
                    ))}
                </div>
            </div>

            {/* Output Format */}
             <div className="space-y-2">
                <h3 className="text-lg font-semibold mb-2">输出格式</h3>
                <select value={settings.format} onChange={(e) => handleSettingChange('format', e.target.value)} className="w-full bg-gray-700 rounded-md p-2 text-white border-gray-600 focus:ring-blue-500 focus:border-blue-500">
                    <option value="image/png">PNG</option>
                    <option value="image/jpeg">JPG</option>
                </select>
                {settings.format === 'image/jpeg' && (
                  <div className="pt-2 animate-fade-in">
                    <label htmlFor="jpeg-quality" className="block text-sm font-medium text-gray-300 mb-1">JPG 质量: <span className="font-bold">{Math.round(settings.jpegQuality * 100)}%</span></label>
                    <input
                      id="jpeg-quality"
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.01"
                      value={settings.jpegQuality}
                      onChange={(e) => handleSettingChange('jpegQuality', parseFloat(e.target.value))}
                      className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer range-lg"
                    />
                  </div>
                )}
            </div>
        </div>

        <div className="mt-8 space-y-3">
             <button onClick={handleApplyChanges} className="w-full bg-gradient-to-br from-blue-600 to-blue-500 text-white font-bold py-3 px-5 rounded-lg transition-all shadow-lg hover:shadow-xl hover:-translate-y-px active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none" disabled={images.length === 0}>
                应用更改到预览
            </button>
            <button onClick={handleExport} className="w-full bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-3 px-5 rounded-lg transition-all shadow-lg hover:shadow-xl hover:-translate-y-px active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none" disabled={!canExport}>
                全部导出 (.zip)
            </button>
        </div>
        <div className="mt-6 border-t border-gray-700 pt-6 space-y-3">
            <label htmlFor="batch-add-more" className="w-full text-center block bg-white/10 border border-white/20 text-gray-200 font-semibold py-3 px-5 rounded-md transition-all hover:bg-white/20 cursor-pointer">
                添加更多图片
            </label>
            <input id="batch-add-more" type="file" multiple className="hidden" accept="image/*" onChange={(e) => e.target.files && addFiles(e.target.files)} />

            <button onClick={handleClear} className="w-full text-center bg-transparent border border-red-500/30 text-red-300 font-semibold py-3 px-5 rounded-md transition-all hover:bg-red-500/20">
                全部清除
            </button>
        </div>
      </div>
      
      {/* Image Grid */}
      <div className="flex-1 min-w-0">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {images.map(image => (
                <div key={image.id} className="bg-black/20 rounded-lg overflow-hidden aspect-square flex items-center justify-center relative shadow-md group">
                    <img src={image.processedUrl || image.originalUrl} alt={image.file.name} className="max-w-full max-h-full object-contain" />
                    
                    {image.isProcessing && (
                         <div className="absolute inset-0 bg-black/70 flex items-center justify-center"><Spinner /></div>
                    )}

                    {image.error && (
                         <div className="absolute inset-0 bg-red-900/90 flex flex-col items-center justify-center p-2 text-center">
                             <p className="text-sm font-bold text-white">处理失败</p>
                             <p className="text-xs text-red-200 mt-1">{image.error}</p>
                         </div>
                    )}
                    
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent text-white text-xs p-2 pt-4 truncate">
                        {image.file.name}
                    </div>

                    <button onClick={() => handleRemoveImage(image.id)} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500" aria-label="移除图片">
                       <CloseIcon className="w-4 h-4" />
                    </button>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export default BatchProcessor;