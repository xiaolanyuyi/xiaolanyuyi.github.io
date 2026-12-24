export interface ProjectItem {
	title: string;
	description: string;
	tags: string[];
	link?: string;
	repo?: string;
	status?: string;
}

export const projects: ProjectItem[] = [
	{
		title: "MultiplayerTPS-Learn",
		description: "基于 Unreal Engine 与 C++ 的多人第三人称射击学习项目。",
		tags: ["Unreal Engine", "C++", "Multiplayer"],
		repo: "https://github.com/xiaolanyuyi/MultiplayerTPS-Learn",
		status: "学习中",
	},
	{
		title: "pipette-vce-compat",
		description:
			"移液枪 × 原版化学扩展 兼容补丁（一键配平）for 深空当铺：可能是偷的 / Probably Stolen 0.46D。",
		tags: ["C#", "Mod", "Game"],
		repo: "https://github.com/xiaolanyuyi/pipette-vce-compat",
		status: "开源",
	},
];
