// Danh sách loại xe được hệ thống RideUp hỗ trợ (dùng chung cho đăng ký & cập nhật phương tiện)
export const VEHICLE_TYPE_OPTIONS = [
  { value: 'CAR_4_SEAT', label: 'Xe 4 chỗ', seats: '4' },
  { value: 'CAR_5_SEAT', label: 'Xe 5 chỗ', seats: '5' },
  { value: 'CAR_7_SEAT', label: 'Xe 7 chỗ', seats: '7' },
  { value: 'VAN_9_SEAT', label: 'Van 9 chỗ', seats: '9' },
  { value: 'VAN_12_SEAT', label: 'Van 12 chỗ', seats: '12' },
  { value: 'LIMOUSINE_9_SEAT', label: 'Limousine 9 chỗ', seats: '9' },
  { value: 'LIMOUSINE_11_SEAT', label: 'Limousine 11 chỗ', seats: '11' },
  { value: 'MINIBUS_16_SEAT', label: 'Minibus 16 chỗ', seats: '16' },
  { value: 'MINIBUS_24_SEAT', label: 'Minibus 24 chỗ', seats: '24' },
  { value: 'BUS_29_SEAT', label: 'Xe khách 29 chỗ', seats: '29' },
  { value: 'BUS_35_SEAT', label: 'Xe khách 35 chỗ', seats: '35' },
  { value: 'BUS_45_SEAT', label: 'Xe khách 45 chỗ', seats: '45' },
];

export const getVehicleTypeLabel = (value) =>
  VEHICLE_TYPE_OPTIONS.find((v) => v.value === value)?.label || value || 'Chưa cập nhật';
