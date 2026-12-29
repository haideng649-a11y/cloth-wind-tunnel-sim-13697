# 来源与算法参考文献（SOURCES.md）

本仓库全部代码、输入数据、矢量线框图与基线轨迹均为原创或由脚本参数化确定性合成。算法与教学参数量级参考以下公开学术与工程常识：

1. **Verlet 质点-弹簧布料仿真与应变限制**：
   - Xavier Provot (1995), *"Deformation Constraints in a Mass-Spring Model to Describe Rigid Cloth Behavior"*, Graphics Interface '95（用于高迭代模式下的结构弹簧不可伸长性约束）。
   - Thomas Jakobsen (2001), *"Advanced Character Physics"*, GDC（用于固定子步长 Verlet 积分与距离约束迭代投影架构）。
2. **教学近似织物参数量级**：
   - `inputs/materials.json` 中的丝绸（~65 g/m²）、棉布（~180 g/m²）、帆布（~420 g/m²）面密度与相对刚度/阻尼顺序基于公开纺织材料力学常识抽象合成，并非任何真实厂商或私有面料检测数据。
3. **色盲安全工程色板**：
   - `inputs/palette.json` 配色遵循 Masataka Okabe & Kei Ito (2008) 公开的 *Color Universal Design (CUD)* 通用无障碍色板原则，确保红绿色盲用户可通过明度、色相与线型三重编码清晰区分曲线与拉伸热力刻度。
4. **确定性伪随机数**：
   - Mulberry32 32-bit 公共领域算法（Tommy Ettinger），用于风洞阵风湍流的跨机器确定性复现。
