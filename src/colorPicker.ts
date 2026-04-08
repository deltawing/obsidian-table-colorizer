import { App, Modal, Setting } from "obsidian";

export class ColorPickerModal extends Modal {
	private color: string = "#ffadad";
	private recentColors: string[];
	private onConfirm: (color: string) => void;

	constructor(
		app: App,
		recentColors: string[],
		onConfirm: (color: string) => void
	) {
		super(app);
		this.recentColors = recentColors;
		this.onConfirm = onConfirm;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();

		this.setTitle("选择颜色");

		// 颜色选择器
		new Setting(contentEl)
			.setName("颜色")
			.addColorPicker((picker) =>
				picker
					.setValue(this.color)
					.onChange((value) => {
						this.color = value;
					})
			);

		// 最近使用的颜色
		if (this.recentColors.length > 0) {
			const recentContainer = contentEl.createEl("div", {
				cls: "tc-recent-colors",
			});

			recentContainer.createEl("label", {
				text: "最近使用: ",
				cls: "tc-recent-label",
			});

			const colorsRow = recentContainer.createEl("div", {
				cls: "tc-recent-row",
			});

			this.recentColors.forEach((color) => {
				const colorBtn = colorsRow.createEl("button", {
					cls: "tc-recent-color-btn",
				});
				colorBtn.style.backgroundColor = color;
				colorBtn.title = color;
				colorBtn.addEventListener("click", () => {
					this.color = color;
					// 更新颜色选择器
					const colorPicker = contentEl.querySelector(
						"input[type=\"color\"]"
					) as HTMLInputElement;
					if (colorPicker) {
						colorPicker.value = color;
					}
				});
			});
		}

		// 按钮行
		const buttonRow = contentEl.createEl("div", {
			cls: "tc-modal-buttons",
		});

		// 取消按钮
		const cancelBtn = buttonRow.createEl("button", {
			text: "取消",
			cls: "mod-secondary",
		});
		cancelBtn.addEventListener("click", () => {
			this.close();
		});

		// 确定按钮
		const confirmBtn = buttonRow.createEl("button", {
			text: "确定",
			cls: "mod-cta",
		});
		confirmBtn.addEventListener("click", () => {
			this.onConfirm(this.color);
			this.close();
		});
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

/**
 * 保存颜色到最近使用列表
 */
export function saveRecentColor(
	recentColors: string[],
	color: string,
	maxCount: number = 4
): string[] {
	// 移除重复项
	const filtered = recentColors.filter((c) => c.toLowerCase() !== color.toLowerCase());
	// 添加到开头
	const updated = [color, ...filtered];
	// 限制数量
	return updated.slice(0, maxCount);
}
