// 单个着色单元格记录
export interface CellColor {
	row: number;      // 行索引
	col: number;      // 列索引
	color: string;    // 颜色值
}

// 单个表格的着色配置
export interface TableColorConfig {
	fingerprint: string;     // 表格内容指纹（用于识别表格）
	cells: CellColor[];      // 着色的单元格列表
}

// 整个文件的颜色配置（保存到 .table_color.json）
export interface FileColorConfig {
	version: number;
	tables: TableColorConfig[];
}

// 插件设置（保存到 data.json）
export interface TableColorSettings {
	enabled: boolean;
	contextMenu: boolean;
	recentColors: string[];
	maxRecentColors: number;
}

export const DEFAULT_SETTINGS: TableColorSettings = {
	enabled: true,
	contextMenu: true,
	recentColors: [],
	maxRecentColors: 4,
};

export const DEFAULT_FILE_CONFIG: FileColorConfig = {
	version: 1,
	tables: [],
};
