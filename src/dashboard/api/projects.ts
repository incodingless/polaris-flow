/**
 * Dashboard 项目注册表 API（传输层薄壳）。
 *
 * 业务语义（注册表读写、校验、stale 判定、init 自动登记）全部在
 * `src/core/runtime/managed-projects.ts`，这里只做转发，保持 router 的动态导入不变。
 */
export {
  listProjects,
  addProject,
  removeProjectById,
  deleteProject,
  setDefaultProject,
  type ProjectItem,
  type ProjectView,
} from '../../core/runtime/managed-projects.js';
