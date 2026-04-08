import { CellColor, FileColorConfig } from "./types";

export class TableColorizer {
	private static COLOR_ATTR = "data-tc-color";

	/**
	 * 生成表格指纹（基于内容）
	 */
	static getTableFingerprint(table: HTMLTableElement): string {
		const rows = table.querySelectorAll("tr");
		let fingerprint = "";
		
		// 取前3行，每行前3个单元格的内容
		for (let i = 0; i < Math.min(rows.length, 3); i++) {
			const row = rows.item(i);
			if (!row) continue;
			const cells = row.querySelectorAll("td, th");
			const rowText = Array.from(cells)
				.slice(0, 3)
				.map(c => (c.textContent?.trim() || "").substring(0, 15))
				.join(",");
			fingerprint += rowText + "|";
		}
		
		return this.simpleHash(fingerprint);
	}

	/**
	 * 简单的字符串哈希
	 */
	private static simpleHash(str: string): string {
		let hash = 0;
		for (let i = 0; i < str.length; i++) {
			const char = str.charCodeAt(i);
			hash = ((hash << 5) - hash) + char;
			hash = hash & hash;
		}
		return Math.abs(hash).toString(36).substring(0, 8);
	}

	/**
	 * 获取单元格位置
	 */
	static getCellPosition(cell: HTMLTableCellElement): { row: number; col: number } | null {
		const row = cell.parentElement;
		if (!row) return null;

		const table = cell.closest("table");
		if (!table) return null;

		const rows = table.querySelectorAll("tr");
		const rowIndex = Array.from(rows).indexOf(row as HTMLTableRowElement);
		if (rowIndex === -1) return null;

		const colIndex = Array.from(row.children).indexOf(cell);
		if (colIndex === -1) return null;

		return { row: rowIndex, col: colIndex };
	}

	/**
	 * 设置单元格颜色（视觉）
	 */
	static setCellColor(cell: HTMLTableCellElement, color: string | null): void {
		if (color) {
			cell.style.setProperty("background-color", color, "important");
			cell.setAttribute(this.COLOR_ATTR, color);
		} else {
			cell.style.removeProperty("background-color");
			cell.removeAttribute(this.COLOR_ATTR);
		}
	}

	/**
	 * 给整行上色（返回所有被着色的单元格位置）
	 */
	static colorRow(cell: HTMLTableCellElement, color: string): CellColor[] {
		const row = cell.parentElement as HTMLTableRowElement;
		if (!row) return [];

		const table = cell.closest("table");
		if (!table) return [];

		const rows = table.querySelectorAll("tr");
		const rowIndex = Array.from(rows).indexOf(row);
		
		const affected: CellColor[] = [];
		row.querySelectorAll("td, th").forEach((c, colIndex) => {
			this.setCellColor(c as HTMLTableCellElement, color);
			affected.push({ row: rowIndex, col: colIndex, color });
		});
		
		return affected;
	}

	/**
	 * 给整列上色（返回所有被着色的单元格位置）
	 */
	static colorColumn(cell: HTMLTableCellElement, color: string): CellColor[] {
		const table = cell.closest("table");
		if (!table) return [];

		const row = cell.parentElement;
		if (!row) return [];

		const colIndex = Array.from(row.children).indexOf(cell);
		if (colIndex < 0) return [];

		const affected: CellColor[] = [];
		table.querySelectorAll("tr").forEach((r, rowIndex) => {
			const cellAtCol = r.children[colIndex] as HTMLTableCellElement;
			if (cellAtCol) {
				this.setCellColor(cellAtCol, color);
				affected.push({ row: rowIndex, col: colIndex, color });
			}
		});
		
		return affected;
	}

	/**
	 * 清除整行颜色
	 */
	static clearRowColor(cell: HTMLTableCellElement): void {
		const row = cell.parentElement as HTMLTableRowElement;
		if (!row) return;
		row.querySelectorAll("td, th").forEach((c) => {
			this.setCellColor(c as HTMLTableCellElement, null);
		});
	}

	/**
	 * 清除整列颜色
	 */
	static clearColumnColor(cell: HTMLTableCellElement): void {
		const table = cell.closest("table");
		if (!table) return;

		const row = cell.parentElement;
		if (!row) return;

		const colIndex = Array.from(row.children).indexOf(cell);
		if (colIndex < 0) return;

		table.querySelectorAll("tr").forEach((r) => {
			const cellAtCol = r.children[colIndex] as HTMLTableCellElement;
			if (cellAtCol) {
				this.setCellColor(cellAtCol, null);
			}
		});
	}

	/**
	 * 应用文件颜色配置到当前文档
	 */
	static applyFileConfig(config: FileColorConfig): void {
		const tables = document.querySelectorAll("table");
		
		// 为每个表格找到对应的配置
		tables.forEach((table) => {
			const fingerprint = this.getTableFingerprint(table);
			const tableConfig = config.tables.find(t => t.fingerprint === fingerprint);
			
			if (!tableConfig || tableConfig.cells.length === 0) return;

			// 应用该表格的所有单元格颜色
			const rows = table.querySelectorAll("tr");
			tableConfig.cells.forEach(({ row, col, color }) => {
				const rowEl = rows[row];
				if (!rowEl) return;
				const cell = rowEl.children[col] as HTMLTableCellElement;
				if (cell) {
					this.setCellColor(cell, color);
				}
			});
		});
	}
}
