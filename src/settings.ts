import { App, PluginSettingTab, Setting, Plugin, ButtonComponent } from "obsidian";
import type { TableColorSettings } from "./types";

export class TableColorSettingTab extends PluginSettingTab {
	plugin: Plugin & { settings: TableColorSettings; saveSettings: () => Promise<void>; clearAllColorFiles: () => Promise<void>; };

	constructor(app: App, plugin: Plugin & { settings: TableColorSettings; saveSettings: () => Promise<void>; clearAllColorFiles: () => Promise<void>; }) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName("表格着色设置").setHeading();

		new Setting(containerEl)
			.setName("启用表格着色")
			.setDesc("开启后，右键点击表格单元格可以手动着色")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enabled)
					.onChange(async (value) => {
						this.plugin.settings.enabled = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("最大最近颜色数量")
			.setDesc("右键菜单中保存的最近使用自定义颜色数量")
			.addSlider((slider) =>
				slider
					.setLimits(2, 6, 1)
					.setValue(this.plugin.settings.maxRecentColors)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.maxRecentColors = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("清除当前笔记所有颜色")
			.setDesc("清除当前打开笔记的所有表格着色记录")
			.addButton((btn: ButtonComponent) =>
				btn
					.setButtonText("清除")
					.setWarning()
					.onClick(async () => {
						await this.plugin.clearAllColorFiles();
					})
			);

		containerEl.createEl("div", {
			text: "使用说明：右键点击表格单元格，选择颜色和作用范围（单元格/行/列）进行着色。颜色会自动保存到与笔记同目录的 .table_color.json 文件中。",
			cls: "setting-item-description",
		});
	}
}
