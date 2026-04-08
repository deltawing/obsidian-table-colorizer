import { Plugin, Notice, TFile } from "obsidian";
import { TableColorSettingTab } from "./settings";
import { TableColorSettings, DEFAULT_SETTINGS, FileColorConfig, DEFAULT_FILE_CONFIG, CellColor } from "./types";
import { TableContextMenu } from "./contextMenu";
import { TableColorizer } from "./tableColorizer";

export default class TableColorPlugin extends Plugin {
	settings: TableColorSettings;
	private contextMenu: TableContextMenu;
	private currentFileConfig: FileColorConfig = DEFAULT_FILE_CONFIG;
	private currentColorFile: string = ""; // 当前颜色配置文件路径

	async onload() {
		await this.loadSettings();

		this.contextMenu = new TableContextMenu(
			this.app,
			this.settings,
			this.saveCellColors.bind(this),
			this.clearCellColors.bind(this)
		);
		this.contextMenu.register();

		// 注册 Markdown 后处理器 - 在渲染后恢复颜色
		this.registerMarkdownPostProcessor((element, context) => {
			if (!this.settings.enabled) return;
			
			const tables = element.querySelectorAll("table");
			if (tables.length === 0) return;

			// 延迟恢复颜色
			setTimeout(() => {
				TableColorizer.applyFileConfig(this.currentFileConfig);
			}, 100);
		});

		// 监听文件切换
		this.registerEvent(
			this.app.workspace.on("file-open", (file: TFile | null) => {
				void this.onFileOpen(file);
			})
		);

		this.addSettingTab(new TableColorSettingTab(this.app, this));

		this.addCommand({
			id: "toggle-table-color",
			name: "切换表格着色开关",
			callback: async () => {
				this.settings.enabled = !this.settings.enabled;
				await this.saveSettings();
				new Notice(this.settings.enabled ? "表格着色已开启" : "表格着色已关闭");
				if (this.settings.enabled) {
					TableColorizer.applyFileConfig(this.currentFileConfig);
				} else {
					this.clearAllVisualColors();
				}
			},
		});

		this.addCommand({
			id: "clear-table-colors",
			name: "清除当前笔记表格颜色",
			callback: async () => {
				await this.clearAllColorFiles();
				new Notice("已清除当前笔记的表格颜色");
			},
		});

		// 初始加载
		const activeFile = this.app.workspace.getActiveFile();
		if (activeFile) {
			void this.onFileOpen(activeFile);
		}
	}

	onunload() {
		if (this.contextMenu) {
			this.contextMenu.unregister();
		}
	}

	async loadSettings() {
		const loadedData = await this.loadData() as Partial<TableColorSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedData ?? {});
		if (!this.settings.recentColors) {
			this.settings.recentColors = [];
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	/**
	 * 获取颜色配置文件路径
	 */
	private getColorFilePath(markdownPath: string): string {
		// 将 .md 替换为 .table_color.json
		return markdownPath.replace(/\.md$/i, ".table_color.json");
	}

	/**
	 * 文件打开时加载颜色配置
	 */
	private async onFileOpen(file: TFile | null): Promise<void> {
		if (!file || file.extension !== "md") {
			this.currentFileConfig = { ...DEFAULT_FILE_CONFIG };
			this.currentColorFile = "";
			return;
		}

		this.currentColorFile = this.getColorFilePath(file.path);
		
		try {
			// 检查颜色配置文件是否存在
			const exists = await this.app.vault.adapter.exists(this.currentColorFile);
			if (exists) {
				const content = await this.app.vault.adapter.read(this.currentColorFile);
				const parsed = JSON.parse(content) as unknown;
				this.currentFileConfig = Object.assign({}, DEFAULT_FILE_CONFIG, parsed);
			} else {
				this.currentFileConfig = DEFAULT_FILE_CONFIG;
			}
		} catch (e) {
			console.error("[TableColorizer] 加载颜色配置失败:", e);
			this.currentFileConfig = DEFAULT_FILE_CONFIG;
		}

		// 延迟应用颜色
		if (this.settings.enabled) {
			setTimeout(() => {
				TableColorizer.applyFileConfig(this.currentFileConfig);
			}, 200);
		}
	}

	/**
	 * 保存单元格颜色（添加到配置）
	 */
	async saveCellColors(table: HTMLTableElement, cells: CellColor[]): Promise<void> {
		if (!this.currentColorFile || cells.length === 0) return;

		const fingerprint = TableColorizer.getTableFingerprint(table);
		
		// 找到或创建表格配置
		let tableConfig = this.currentFileConfig.tables.find(t => t.fingerprint === fingerprint);
		if (!tableConfig) {
			tableConfig = { fingerprint, cells: [] };
			this.currentFileConfig.tables.push(tableConfig);
		}

		// 添加或更新单元格颜色
		cells.forEach(({ row, col, color }) => {
			// 移除同一位置的旧记录
			tableConfig.cells = tableConfig.cells.filter(c => !(c.row === row && c.col === col));
			// 添加新记录
			tableConfig.cells.push({ row, col, color });
		});

		await this.saveCurrentFileConfig();
	}

	/**
	 * 清除单元格颜色（从配置中移除）
	 */
	async clearCellColors(
		table: HTMLTableElement, 
		positions: { row: number; col: number }[]
	): Promise<void> {
		if (!this.currentColorFile || positions.length === 0) {
			console.debug("[TableColorizer] clearCellColors: 无颜色文件或空位置");
			return;
		}

		const fingerprint = TableColorizer.getTableFingerprint(table);
		console.debug(`[TableColorizer] 清除颜色: fingerprint=${fingerprint}, 位置数=${positions.length}`);
		console.debug(`[TableColorizer] 当前表格数: ${this.currentFileConfig.tables.length}`);
		console.debug(`[TableColorizer] 可用 fingerprints: ${this.currentFileConfig.tables.map(t => t.fingerprint).join(", ")}`);
		
		const tableConfig = this.currentFileConfig.tables.find(t => t.fingerprint === fingerprint);
		
		if (!tableConfig) {
			console.debug("[TableColorizer] 未找到匹配的表格配置!");
			return;
		}

		// 移除指定位置的单元格
		tableConfig.cells = tableConfig.cells.filter(
			c => !positions.some(p => p.row === c.row && p.col === c.col)
		);

		// 如果表格没有着色单元格了，移除整个表格配置
		if (tableConfig.cells.length === 0) {
			this.currentFileConfig.tables = this.currentFileConfig.tables.filter(
				t => t.fingerprint !== fingerprint
			);
		}

		await this.saveCurrentFileConfig();
	}

	/**
	 * 保存当前文件配置
	 */
	private async saveCurrentFileConfig(): Promise<void> {
		if (!this.currentColorFile) {
			console.debug("[TableColorizer] saveCurrentFileConfig: 无颜色文件");
			return;
		}

		try {
			// 如果没有着色了，删除文件
			const tableCount = this.currentFileConfig.tables.length;
			const emptyTableCount = this.currentFileConfig.tables.filter(t => t.cells.length === 0).length;
			console.debug(`[TableColorizer] 保存配置: ${tableCount} 表格, ${emptyTableCount} 个空表格`);
			
			if (this.currentFileConfig.tables.length === 0 || 
			    this.currentFileConfig.tables.every(t => t.cells.length === 0)) {
				console.debug(`[TableColorizer] 删除空颜色文件: ${this.currentColorFile}`);
				const exists = await this.app.vault.adapter.exists(this.currentColorFile);
				if (exists) {
					await this.app.vault.adapter.remove(this.currentColorFile);
					console.debug("[TableColorizer] 文件已删除");
				}
				return;
			}

			// 保存到文件
			const content = JSON.stringify(this.currentFileConfig, null, 2);
			await this.app.vault.adapter.write(this.currentColorFile, content);
		} catch (e) {
			console.error("[TableColorizer] 保存颜色配置失败:", e);
		}
	}

	/**
	 * 清除当前文件的所有颜色
	 */
	async clearAllColorFiles(): Promise<void> {
		if (!this.currentColorFile) return;

		this.currentFileConfig = DEFAULT_FILE_CONFIG;
		this.clearAllVisualColors();

		try {
			const exists = await this.app.vault.adapter.exists(this.currentColorFile);
			if (exists) {
				await this.app.vault.adapter.remove(this.currentColorFile);
			}
		} catch (e) {
			console.error("[TableColorizer] 删除颜色配置失败:", e);
		}
	}

	/**
	 * 清除所有视觉颜色（不清除配置）
	 */
	private clearAllVisualColors(): void {
		document.querySelectorAll("table td, table th").forEach(cell => {
			TableColorizer.setCellColor(cell as HTMLTableCellElement, null);
		});
	}
}
