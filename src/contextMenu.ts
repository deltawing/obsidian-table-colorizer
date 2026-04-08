import { App, Menu, Notice } from "obsidian";
import { TableColorizer } from "./tableColorizer";
import { TableColorSettings, CellColor } from "./types";
import { ColorPickerModal, saveRecentColor } from "./colorPicker";

export class TableContextMenu {
	private app: App;
	private settings: TableColorSettings;
	private saveCellColors: (table: HTMLTableElement, cells: CellColor[]) => Promise<void>;
	private clearCellColors: (table: HTMLTableElement, positions: { row: number; col: number }[]) => Promise<void>;

	private presetColors = [
		"#ffadad", "#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff",
		"#a0c4ff", "#bdb2ff", "#ffc6ff", "#ff0000", "#00ff00",
		"#0000ff", "#ffff00",
	];

	constructor(
		app: App,
		settings: TableColorSettings,
		saveCellColors: (table: HTMLTableElement, cells: CellColor[]) => Promise<void>,
		clearCellColors: (table: HTMLTableElement, positions: { row: number; col: number }[]) => Promise<void>
	) {
		this.app = app;
		this.settings = settings;
		this.saveCellColors = saveCellColors;
		this.clearCellColors = clearCellColors;
	}

	register(): void {
		document.addEventListener("contextmenu", this.handleContextMenu);
	}

	unregister(): void {
		document.removeEventListener("contextmenu", this.handleContextMenu);
	}

	private handleContextMenu = (event: MouseEvent): void => {
		if (!this.settings.enabled) return;

		const target = event.target as HTMLElement;
		const cell = target.closest("td, th") as HTMLTableCellElement;
		if (!cell) return;

		const table = cell.closest("table");
		if (!table) return;

		event.preventDefault();
		this.showColorMenu(cell, table, event);
	};

	private showColorMenu(cell: HTMLTableCellElement, table: HTMLTableElement, event: MouseEvent): void {
		const menu = new Menu();

		menu.addItem((item) => item.setTitle("表格着色").setDisabled(true));
		menu.addSeparator();

		menu.addItem((item) => {
			item.setTitle("应用到单元格").setIcon("square").onClick(() => {
				this.showColorPicker(cell, table, "cell");
			});
		});

		menu.addItem((item) => {
			item.setTitle("应用到整行").setIcon("rows").onClick(() => {
				this.showColorPicker(cell, table, "row");
			});
		});

		menu.addItem((item) => {
			item.setTitle("应用到整列").setIcon("columns").onClick(() => {
				this.showColorPicker(cell, table, "column");
			});
		});

		menu.addSeparator();

		menu.addItem((item) => {
			item.setTitle("清除颜色").setIcon("eraser").onClick(() => {
				void this.clearColor(cell, table, "cell");
			});
		});

		menu.addItem((item) => {
			item.setTitle("清除整行颜色").setIcon("eraser").onClick(() => {
				void this.clearColor(cell, table, "row");
			});
		});

		menu.addItem((item) => {
			item.setTitle("清除整列颜色").setIcon("eraser").onClick(() => {
				void this.clearColor(cell, table, "column");
			});
		});

		menu.showAtMouseEvent(event);
	}

	private showColorPicker(cell: HTMLTableCellElement, table: HTMLTableElement, scope: "cell" | "row" | "column"): void {
		const menu = new Menu();
		menu.addItem((item) => item.setTitle("选择颜色").setDisabled(true));
		menu.addSeparator();

		// 预设颜色
		for (const color of this.presetColors) {
			menu.addItem((item) => {
				const fragment = document.createDocumentFragment();
				const preview = document.createElement("span");
				preview.className = "tc-color-preview";
				preview.style.backgroundColor = color;
				fragment.appendChild(preview);
				fragment.appendChild(document.createTextNode(` ${color}`));

				item.setTitle(fragment).onClick(() => {
					void this.applyColor(cell, table, color, scope);
				});
			});
		}

		menu.addSeparator();

		// 最近颜色
		if (this.settings.recentColors.length > 0) {
			menu.addItem((item) => item.setTitle("最近使用:").setDisabled(true));
			for (const color of this.settings.recentColors) {
				menu.addItem((item) => {
					const fragment = document.createDocumentFragment();
					const preview = document.createElement("span");
					preview.className = "tc-color-preview";
					preview.style.backgroundColor = color;
					fragment.appendChild(preview);
					fragment.appendChild(document.createTextNode(` ${color}`));

					item.setTitle(fragment).onClick(() => {
						void this.applyColor(cell, table, color, scope);
					});
				});
			}
			menu.addSeparator();
		}

		// 自定义颜色
		menu.addItem((item) => {
			item.setTitle("自定义颜色...").setIcon("palette").onClick(() => {
				this.promptCustomColor(cell, table, scope);
			});
		});

		menu.showAtPosition({ x: 0, y: 0 });
	}

	private promptCustomColor(cell: HTMLTableCellElement, table: HTMLTableElement, scope: "cell" | "row" | "column"): void {
		const modal = new ColorPickerModal(
			this.app,
			this.settings.recentColors,
			(color) => {
				void this.applyColor(cell, table, color, scope);
				void (async () => {
					this.settings.recentColors = saveRecentColor(
						this.settings.recentColors,
						color,
						this.settings.maxRecentColors
					);
				})();
			}
		);
		modal.open();
	}

	/**
	 * 应用颜色 - 单元格级记录
	 */
	private async applyColor(
		cell: HTMLTableCellElement, 
		table: HTMLTableElement, 
		color: string, 
		scope: "cell" | "row" | "column"
	): Promise<void> {
		let affectedCells: CellColor[] = [];

		switch (scope) {
			case "cell": {
				TableColorizer.setCellColor(cell, color);
				const pos = TableColorizer.getCellPosition(cell);
				if (pos) {
					affectedCells.push({ row: pos.row, col: pos.col, color });
				}
				break;
			}
			case "row":
				affectedCells = TableColorizer.colorRow(cell, color);
				break;
			case "column":
				affectedCells = TableColorizer.colorColumn(cell, color);
				break;
		}

		if (affectedCells.length > 0) {
			await this.saveCellColors(table, affectedCells);
		}

		new Notice(`已应用颜色到 ${affectedCells.length} 个单元格`);
	}

	/**
	 * 清除颜色 - 单元格级清除
	 */
	private async clearColor(
		cell: HTMLTableCellElement, 
		table: HTMLTableElement, 
		scope: "cell" | "row" | "column"
	): Promise<void> {
		const positions: { row: number; col: number }[] = [];

		switch (scope) {
			case "cell": {
				TableColorizer.setCellColor(cell, null);
				const pos = TableColorizer.getCellPosition(cell);
				if (pos) {
					positions.push({ row: pos.row, col: pos.col });
				}
				break;
			}
			case "row": {
				const row = cell.parentElement as HTMLTableRowElement;
				if (row) {
					const tableEl = cell.closest("table");
					if (tableEl) {
						const rows = tableEl.querySelectorAll("tr");
						const rowIndex = Array.from(rows).indexOf(row);
						row.querySelectorAll("td, th").forEach((c, colIndex) => {
							TableColorizer.setCellColor(c as HTMLTableCellElement, null);
							positions.push({ row: rowIndex, col: colIndex });
						});
					}
				}
				break;
			}
			case "column": {
				const row = cell.parentElement;
				if (row) {
					const colIndex = Array.from(row.children).indexOf(cell);
					table.querySelectorAll("tr").forEach((r, rowIndex) => {
						const cellAtCol = r.children[colIndex] as HTMLTableCellElement;
						if (cellAtCol) {
							TableColorizer.setCellColor(cellAtCol, null);
							positions.push({ row: rowIndex, col: colIndex });
						}
					});
				}
				break;
			}
		}

		if (positions.length > 0) {
			await this.clearCellColors(table, positions);
		}

		new Notice(`已清除 ${positions.length} 个单元格的颜色`);
	}
}
