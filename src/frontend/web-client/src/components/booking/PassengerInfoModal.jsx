import React, { useState, useEffect } from 'react';
import { X, Calendar, AlertCircle } from 'lucide-react';
import DatePickerPopover, { isBirthDateValidForPassenger } from '../search/DatePickerPopover';
import { useToastStore } from '../../stores/useToastStore';
import './PassengerInfoModal.css';

const formatDisplayDate = (isoStr) => {
  if (!isoStr) return '';
  try {
    const parts = isoStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return isoStr;
  } catch {
    return isoStr;
  }
};

export default function PassengerInfoModal({
  isOpen,
  onClose,
  passenger,
  onSave,
}) {
  const showToast = useToastStore((state) => state.showToast);

  const [title, setTitle] = useState('MR');
  const [gender, setGender] = useState('MALE');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [identityDocument, setIdentityDocument] = useState('');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen && passenger) {
      const initialTitle = passenger.title || (passenger.type === 'ADULT' ? 'MR' : 'MSTR');
      const isMale = ['MR', 'MSTR', 'INF_M'].includes(initialTitle);
      setTitle(initialTitle);
      setGender(isMale ? 'MALE' : 'FEMALE');
      setLastName(passenger.lastName || '');
      setFirstName(passenger.firstName || '');
      setPhone(passenger.phone || '');
      setDateOfBirth(passenger.dateOfBirth || '');
      setIdentityDocument(passenger.identityDocument || '');
      setIsDatePickerOpen(false);
      setErrors({});
    }
  }, [isOpen, passenger]);

  if (!isOpen || !passenger) return null;

  const isAdult = passenger.type === 'ADULT';

  const handleGenderChange = (val) => {
    setGender(val);
    if (val === 'MALE') {
      setTitle(isAdult ? 'MR' : passenger.type === 'CHILD' ? 'MSTR' : 'INF_M');
    } else {
      setTitle(isAdult ? 'MS' : passenger.type === 'CHILD' ? 'MISS' : 'INF_F');
    }
  };

  const handleSave = (e) => {
    e.preventDefault();
    const newErrors = {};

    // 1. Kiểm tra độ dài Họ >= 2
    if (!lastName?.trim() || lastName.trim().length < 2) {
      newErrors.lastName = 'Họ phải có tối thiểu 2 ký tự.';
    }

    // 2. Kiểm tra độ dài Tên >= 2
    if (!firstName?.trim() || firstName.trim().length < 2) {
      newErrors.firstName = 'Tên phải có tối thiểu 2 ký tự.';
    }

    // 3. Kiểm tra ngày sinh
    if (!dateOfBirth) {
      newErrors.dateOfBirth = 'Vui lòng chọn ngày sinh.';
    } else {
      const birthDateObj = new Date(`${dateOfBirth}T00:00:00`);
      if (!isBirthDateValidForPassenger(birthDateObj, passenger.type)) {
        newErrors.dateOfBirth = isAdult
          ? 'Người lớn phải từ 12 tuổi trở lên.'
          : passenger.type === 'CHILD'
          ? 'Trẻ em phải từ 2 đến dưới 12 tuổi.'
          : 'Em bé phải dưới 2 tuổi.';
      }
    }

    // 4. Nếu là Người lớn: Bắt buộc CCCD đúng 12 chữ số
    const trimmedDoc = (identityDocument || '').trim();
    if (isAdult && !/^\d{12}$/.test(trimmedDoc)) {
      newErrors.identityDocument = 'Số CCCD phải gồm đúng 12 chữ số.';
    }

    // 5. Nếu có nhập số điện thoại: phải gồm đúng 10 chữ số
    const trimmedPhone = (phone || '').trim();
    if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone)) {
      newErrors.phone = 'Số điện thoại phải gồm đúng 10 chữ số.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      showToast('Vui lòng kiểm tra lại thông tin hành khách.', 'error');
      return;
    }

    onSave({
      title,
      lastName: lastName.trim().toUpperCase(),
      firstName: firstName.trim().toUpperCase(),
      phone: phone.trim(),
      dateOfBirth,
      identityDocument: isAdult ? identityDocument.trim().toUpperCase() : '',
    });

    showToast(`Đã lưu thông tin cho ${passenger.typeLabel} ${passenger.number || ''}!`, 'success');
    onClose();
  };

  return (
    <div className="passenger-modal-backdrop" onClick={onClose}>
      <div className="passenger-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header Modal - Bấm X để đóng card */}
        <div className="passenger-modal-header">
          <div>
            <h2>Điền thông tin: {passenger.typeLabel} {passenger.number}</h2>
            <p className="passenger-modal-sub">
              {isAdult && 'Áp dụng cho hành khách từ 12 tuổi trở lên'}
              {passenger.type === 'CHILD' && 'Áp dụng cho trẻ em từ 2 đến dưới 12 tuổi'}
              {passenger.type === 'INFANT' && 'Áp dụng cho em bé dưới 2 tuổi'}
            </p>
          </div>
          <button type="button" className="btn-modal-close" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSave} className="passenger-modal-body">
          {/* HÀNG 1: Quý danh/Giới tính, Ngày sinh, Số CCCD/Hộ chiếu CHUNG HÀNG */}
          <div className="pax-modal-grid-3">
            {/* Giới tính: Radio button Nam / Nữ trong hộp viền bo góc chuẩn theo ảnh mẫu */}
            <div className="booking-form-group">
              <label>
                Giới tính <span className="req">*</span>
              </label>
              <div className="gender-radio-card-box">
                <label className="gender-radio-option">
                  <input
                    type="radio"
                    name={`pax-gender-${passenger.id || passenger.number}`}
                    value="MALE"
                    checked={gender === 'MALE'}
                    onChange={() => handleGenderChange('MALE')}
                    className="gender-radio-input"
                  />
                  <span className="gender-custom-circle"></span>
                  <span className="gender-label-text">Nam</span>
                </label>

                <label className="gender-radio-option">
                  <input
                    type="radio"
                    name={`pax-gender-${passenger.id || passenger.number}`}
                    value="FEMALE"
                    checked={gender === 'FEMALE'}
                    onChange={() => handleGenderChange('FEMALE')}
                    className="gender-radio-input"
                  />
                  <span className="gender-custom-circle"></span>
                  <span className="gender-label-text">Nữ</span>
                </label>
              </div>
            </div>

            {/* Ngày sinh (Tích hợp DatePickerPopover tự động flip chống che) */}
            <div className="booking-form-group compact-popover-anchor">
              <label>
                Ngày sinh <span className="req">*</span>
              </label>
              <div
                className={`booking-form-input birth-date-trigger ${errors.dateOfBirth ? 'input-error' : ''}`}
                onClick={() => setIsDatePickerOpen(!isDatePickerOpen)}
                role="button"
                tabIndex={0}
              >
                <Calendar size={16} className="field-icon-calendar" />
                <span className={dateOfBirth ? 'date-filled' : 'date-placeholder'}>
                  {formatDisplayDate(dateOfBirth) || 'Chọn ngày sinh'}
                </span>
              </div>

              <DatePickerPopover
                isOpen={isDatePickerOpen}
                onClose={() => setIsDatePickerOpen(false)}
                value={dateOfBirth}
                onChange={(val) => {
                  setDateOfBirth(val);
                  setIsDatePickerOpen(false);
                  if (errors.dateOfBirth) setErrors((prev) => ({ ...prev, dateOfBirth: null }));
                }}
                isBirthDate={true}
                passengerType={passenger.type}
              />
              {errors.dateOfBirth && <span className="field-error-text">{errors.dateOfBirth}</span>}
            </div>

            {/* Số CCCD */}
            <div className="booking-form-group">
              <label>
                Số CCCD {isAdult && <span className="req">*</span>}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                className={`booking-form-input ${errors.identityDocument ? 'input-error' : ''}`}
                placeholder={isAdult ? 'Nhập đủ 12 chữ số CCCD' : 'Không yêu cầu'}
                value={identityDocument}
                disabled={!isAdult}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 12);
                  setIdentityDocument(digitsOnly);
                  if (errors.identityDocument) setErrors((prev) => ({ ...prev, identityDocument: null }));
                }}
                required={isAdult}
              />
              {errors.identityDocument && (
                <span className="field-error-text">{errors.identityDocument}</span>
              )}
            </div>
          </div>

          {/* HÀNG 2: Họ tên, Số điện thoại CHUNG HÀNG - Có kiểm tra độ dài Họ & Tên >= 2 */}
          <div className="pax-modal-grid-3">
            {/* Họ */}
            <div className="booking-form-group">
              <label>
                Họ (như trong giấy tờ) <span className="req">*</span>
              </label>
              <input
                type="text"
                className={`booking-form-input text-uppercase ${errors.lastName ? 'input-error' : ''}`}
                placeholder="VD: NGUYEN"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value.toUpperCase());
                  if (errors.lastName) setErrors((prev) => ({ ...prev, lastName: null }));
                }}
                required
              />
              {errors.lastName && <span className="field-error-text">{errors.lastName}</span>}
            </div>

            {/* Tên đệm & Tên */}
            <div className="booking-form-group">
              <label>
                Tên đệm & Tên <span className="req">*</span>
              </label>
              <input
                type="text"
                className={`booking-form-input text-uppercase ${errors.firstName ? 'input-error' : ''}`}
                placeholder="VD: VAN A"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value.toUpperCase());
                  if (errors.firstName) setErrors((prev) => ({ ...prev, firstName: null }));
                }}
                required
              />
              {errors.firstName && <span className="field-error-text">{errors.firstName}</span>}
            </div>

            {/* Số điện thoại */}
            <div className="booking-form-group">
              <label>Số điện thoại liên hệ</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                className={`booking-form-input ${errors.phone ? 'input-error' : ''}`}
                placeholder="VD: 0912345678"
                value={phone}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setPhone(digitsOnly);
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: null }));
                }}
              />
              {errors.phone && (
                <span className="field-error-text">{errors.phone}</span>
              )}
            </div>
          </div>

          {!isAdult && (
            <div className="child-notice-box">
              <AlertCircle size={15} />
              <span>
                Hành khách {passenger.typeLabel} không yêu cầu nhập CCCD/Hộ chiếu. Giấy khai sinh sẽ được kiểm tra khi làm thủ tục check-in tại sân bay.
              </span>
            </div>
          )}

          {/* Modal Footer - BỎ BUTTON HỦY, CHỈ GIỮ LẠI NÚT LƯU THÔNG TIN (ĐÓNG QUA NÚT X) */}
          <div className="passenger-modal-actions">
            <button type="submit" className="btn-modal-save">
              <span>Lưu thông tin</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
