# Template LaTeX - Báo Cáo TDTU
## Trường Đại học Tôn Đức Thắng | Khoa Công Nghệ Thông Tin

---

## Cấu trúc thư mục

```
latex_template/
├── main.tex                        ← File gốc, chạy file này để biên dịch
├── references.bib                  ← Cơ sở dữ liệu tài liệu tham khảo
│
├── frontmatter/                    ← Phần đầu (đánh số La Mã)
│   ├── bia_ngoai.tex               ← Bìa ngoài (không có GVHD)
│   ├── bia_trong.tex               ← Bìa trong (có tên GVHD)
│   ├── loi_cam_on.tex              ← Lời cảm ơn
│   ├── cam_doan.tex                ← Cam đoan
│   ├── tom_tat.tex                 ← Tóm tắt (VI + EN)
│   └── danh_muc_viet_tat.tex       ← Danh mục chữ viết tắt
│
└── chapters/                       ← Nội dung chính (đánh số Ả Rập)
    ├── chuong1.tex                 ← Chương 1: Mở đầu & Tổng quan
    ├── chuong2.tex                 ← Chương 2: Cơ sở lý thuyết
    ├── chuong3.tex                 ← Chương 3: Mô hình đề xuất
    ├── chuong4.tex                 ← Chương 4: Thực nghiệm
    └── chuong5.tex                 ← Chương 5: Kết luận
```

---

## Cách chỉnh thông tin đề tài

Mở `main.tex` và chỉnh phần sau:

```latex
\newcommand{\TenDeTai}{TÊN ĐỀ TÀI}
\newcommand{\SinhVienA}{Họ và Tên Sinh Viên 1 -- MSSV}
\newcommand{\SinhVienB}{Họ và Tên Sinh Viên 2 -- MSSV}
\newcommand{\GiangVienHD}{TS. Nguyễn Văn A}
\newcommand{\LoaiBaoCao}{BÁO CÁO GIỮA KỲ}
\newcommand{\MonHoc}{NHẬP MÔN\\XỬ LÝ NGÔN NGỮ TỰ NHIÊN}
\newcommand{\NamHoc}{2024}
\newcommand{\Khoa}{CÔNG NGHỆ THÔNG TIN}
```

---

## Cách biên dịch

### Yêu cầu
- **Trình biên dịch:** XeLaTeX (khuyến nghị) hoặc LuaLaTeX
- **Bộ xử lý tài liệu tham khảo:** Biber (đi kèm TeX Live / MiKTeX)
- **Font:** Times New Roman (cài sẵn trên Windows/macOS; Linux cần cài thêm)

### Lệnh biên dịch (Terminal)
```bash
xelatex main.tex
biber main
xelatex main.tex
xelatex main.tex
```
> Chạy XeLaTeX 3 lần để cập nhật đầy đủ mục lục và tài liệu tham khảo.

### Dùng IDE (khuyến nghị)
- **Overleaf:** Upload toàn bộ thư mục, đặt compiler = XeLaTeX, bibliography = Biber
- **TeXstudio / VS Code + LaTeX Workshop:** Cấu hình recipe `xelatex → biber → xelatex × 2`

---

## Thêm hình vẽ

```latex
\begin{figure}[H]
  \centering
  \includegraphics[width=0.8\textwidth]{figures/ten_hinh.png}
  \caption{Chú thích hình}
  \label{fig:ten_nhan}
\end{figure}
```
- Đặt ảnh vào thư mục `figures/` (tạo thêm thư mục này nếu cần)
- Hình được đánh số tự động theo chương: Hình 2.1, Hình 4.1, ...

---

## Thêm bảng biểu

```latex
\begin{table}[H]
  \centering
  \caption{Chú thích bảng}
  \label{tab:ten_nhan}
  \begin{tabular}{lcc}
    \toprule
    \textbf{Cột 1} & \textbf{Cột 2} & \textbf{Cột 3} \\
    \midrule
    Dữ liệu        & 123            & 456            \\
    \bottomrule
  \end{tabular}
\end{table}
```

---

## Trích dẫn tài liệu tham khảo

Thêm mục vào `references.bib`, sau đó trong văn bản dùng:
```latex
\parencite{Hochreiter1997}       % → (Hochreiter & Schmidhuber, 1997)
\textcite{Vaswani2023}           % → Vaswani et al. (2023)
```

---

## Lưu ý font

Nếu dùng **pdfLaTeX** (không hỗ trợ fontspec), thay dòng fontspec trong `main.tex`:
```latex
% Xóa hoặc comment 2 dòng này:
% \usepackage{fontspec}
% \setmainfont{Times New Roman}

% Thêm dòng này:
\usepackage{mathptmx}   % Times New Roman cho pdfLaTeX
```
