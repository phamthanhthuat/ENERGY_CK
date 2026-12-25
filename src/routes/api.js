const express = require('express');
const router = express.Router();

const { authenticate } = require('../middleware/auth');
const { authorize, authorizeAny } = require('../middleware/rbac');

const authCtrl = require('../controllers/authController');
const productCtrl = require('../controllers/productController');
const posCtrl = require('../controllers/posController');
const returnCtrl = require('../controllers/returnController');
const inventoryCtrl = require('../controllers/inventoryController');
const codCtrl = require('../controllers/codController');
const reportCtrl = require('../controllers/reportController');
const customerCtrl = require('../controllers/customerController');
const systemCtrl = require('../controllers/systemController');

// ==========================================
// 1. AUTHENTICATION
// ==========================================
router.post('/auth/login', authCtrl.login);
router.get('/auth/profile', authenticate, authCtrl.getProfile);
router.post('/auth/change-password', authenticate, authCtrl.changePassword);

router.get('/products', authenticate, authorize('TRA_CUU_SP'), productCtrl.getProducts);
router.get('/products/:id', authenticate, authorize('TRA_CUU_SP'), productCtrl.getProductById);
router.post('/products', authenticate, authorize('QUAN_LY_KHO'), productCtrl.createProduct);
router.put('/products/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.updateProduct);
router.delete('/products/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.deleteProduct);

router.get('/categories', authenticate, authorize('TRA_CUU_SP'), productCtrl.getCategories);
router.post('/categories', authenticate, authorize('QUAN_LY_KHO'), productCtrl.createCategory);
router.put('/categories/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.updateCategory);
router.delete('/categories/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.deleteCategory);
router.get('/brands', authenticate, authorize('TRA_CUU_SP'), productCtrl.getBrands);
router.post('/brands', authenticate, authorize('QUAN_LY_KHO'), productCtrl.createBrand);
router.put('/brands/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.updateBrand);
router.delete('/brands/:id', authenticate, authorize('QUAN_LY_KHO'), productCtrl.deleteBrand);
router.post('/products-image', authenticate, authorize('QUAN_LY_KHO'), productCtrl.uploadProductImage);

router.post('/invoices', authenticate, authorize('BAN_HANG'), posCtrl.createInvoice);
router.get('/invoices', authenticate, authorize('BAN_HANG'), posCtrl.getInvoices);
router.get('/invoices/:id', authenticate, authorize('BAN_HANG'), posCtrl.getInvoiceById);

router.post('/returns', authenticate, authorize('DOI_TRA'), returnCtrl.processReturn);
router.get('/returns', authenticate, authorize('DOI_TRA'), returnCtrl.getReturnHistory);

router.post('/inventory/receipts', authenticate, authorize('NHAP_KHO'), inventoryCtrl.createReceipt);
router.get('/inventory/receipts', authenticate, authorizeAny('NHAP_KHO', 'DUYET_NHAP_KHO'), inventoryCtrl.getReceipts);
router.get('/inventory/receipts/:id', authenticate, authorize('NHAP_KHO'), inventoryCtrl.getReceiptById);

router.post('/inventory/stock-check', authenticate, authorize('KIEM_KE'), inventoryCtrl.processStockCheck);
router.get('/inventory/stock-checks', authenticate, authorizeAny('KIEM_KE', 'DUYET_NHAP_KHO'), inventoryCtrl.getStockChecks);
router.get('/inventory/stock-checks/:id', authenticate, authorizeAny('KIEM_KE', 'DUYET_NHAP_KHO'), inventoryCtrl.getStockCheckById);
router.post('/inventory/stock-checks/:id/approve', authenticate, authorize('DUYET_NHAP_KHO'), inventoryCtrl.approveStockCheck);

router.get('/suppliers', authenticate, authorize('NHAP_KHO'), inventoryCtrl.getSuppliers);
router.post('/suppliers', authenticate, authorize('QUAN_LY_KHO'), inventoryCtrl.createSupplier);
router.put('/suppliers/:id', authenticate, authorize('QUAN_LY_KHO'), inventoryCtrl.updateSupplier);
router.delete('/suppliers/:id', authenticate, authorize('QUAN_LY_KHO'), inventoryCtrl.deleteSupplier);

router.get('/cod/deliveries', authenticate, authorize('DOI_SOAT_COD'), codCtrl.getDeliveries);
router.put('/cod/deliveries/:id', authenticate, authorize('DOI_SOAT_COD'), codCtrl.updateDelivery);
router.post('/cod/deliveries/:id/reconcile', authenticate, authorize('DOI_SOAT_COD'), codCtrl.reconcileDelivery);

router.get('/customers', authenticate, authorize('KHACH_HANG'), customerCtrl.getCustomers);
router.get('/customers/phone/:phone', authenticate, authorizeAny('BAN_HANG', 'KHACH_HANG'), customerCtrl.getCustomerByPhone);
router.post('/customers', authenticate, authorizeAny('BAN_HANG', 'KHACH_HANG'), customerCtrl.createCustomer);

router.get('/promotions/pending', authenticate, authorize('DUYET_KHUYEN_MAI'), customerCtrl.getPendingPromotions);
router.put('/promotions/:id/approval', authenticate, authorize('DUYET_KHUYEN_MAI'), customerCtrl.reviewPromotion);
router.get('/promotions', authenticate, authorizeAny('BAN_HANG', 'KHACH_HANG', 'DUYET_KHUYEN_MAI'), customerCtrl.getPromotions);
router.post('/promotions', authenticate, authorizeAny('KHACH_HANG', 'DUYET_KHUYEN_MAI'), customerCtrl.createPromotion);
router.get('/promotions/check/:code', authenticate, authorize('BAN_HANG'), customerCtrl.checkPromotionCode);

router.get('/reports/summary', authenticate, authorize('BAO_CAO_DOANH_THU'), reportCtrl.getDashboardSummary);
router.get('/reports/revenue', authenticate, authorize('BAO_CAO_DOANH_THU'), reportCtrl.getRevenueReport);
router.get('/reports/revenue/export', authenticate, authorize('BAO_CAO_DOANH_THU'), reportCtrl.exportRevenueExcel);

router.get('/pricing-policy', authenticate, authorizeAny('BAN_HANG', 'QUAN_LY_CHINH_SACH_GIA'), systemCtrl.getPricingPolicy);
router.get('/system/employees', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.getEmployees);
router.post('/system/employees', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.createEmployee);
router.put('/system/employees/:id', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.updateEmployee);
router.put('/system/employees/:id/toggle-status', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.toggleEmployeeStatus);

router.get('/system/roles-permissions', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.getRolesAndPermissions);
router.post('/system/roles-permissions', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.updateRolePermissions);

router.get('/system/parameters', authenticate, authorize('QUAN_TRI_HE_THONG'), systemCtrl.getSystemParameters);
router.put('/system/parameters/:key', authenticate, authorizeAny('QUAN_TRI_HE_THONG', 'QUAN_LY_CHINH_SACH_GIA'), systemCtrl.updateSystemParameter);

router.get('/system/audit-logs', authenticate, authorize('AUDIT_LOG'), systemCtrl.getAuditLogs);
router.post('/system/backup', authenticate, authorize('BACKUP_RESTORE'), systemCtrl.backupDatabase);
router.post('/system/restore', authenticate, authorize('BACKUP_RESTORE'), systemCtrl.restoreDatabase);

module.exports = router;
