import React from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const COLORS = { surface: '#FFFFFF', primary: '#0ea5e9', text: '#0F172A', textMuted: '#64748B', border: '#E2E8F0' };

// Nội dung điều khoản: mỗi mục gồm tiêu đề, đoạn văn (paragraphs) và/hoặc danh sách (bullets)
const TERMS_PARTS = [
  {
    key: 'terms',
    title: 'PHẦN I. ĐIỀU KHOẢN SỬ DỤNG',
    sections: [
      {
        title: '1. Giới thiệu chung',
        paragraphs: [
          'Chào mừng bạn đến với ứng dụng dành cho tài xế. Khi đăng ký và sử dụng ứng dụng, bạn xác nhận đã đọc, hiểu và đồng ý tuân thủ toàn bộ các điều khoản, điều kiện được quy định trong văn bản này.',
          'Ứng dụng cung cấp nền tảng kết nối giữa tài xế và khách hàng có nhu cầu sử dụng dịch vụ vận chuyển, hỗ trợ tài xế tiếp nhận chuyến đi, quản lý lịch trình, theo dõi doanh thu và thực hiện các hoạt động liên quan đến dịch vụ vận chuyển.',
        ],
      },
      {
        title: '2. Điều kiện đăng ký tài khoản',
        paragraphs: ['Để đăng ký và sử dụng tài khoản tài xế, người dùng cần đáp ứng các điều kiện sau:'],
        bullets: [
          'Là công dân đủ độ tuổi được phép tham gia hoạt động lái xe theo quy định pháp luật.',
          'Có giấy phép lái xe hợp lệ, phù hợp với loại phương tiện đăng ký.',
          'Cung cấp đầy đủ, chính xác thông tin cá nhân theo yêu cầu của ứng dụng.',
          'Có giấy tờ tùy thân và giấy tờ phương tiện hợp lệ.',
          'Có đủ năng lực hành vi dân sự và chịu trách nhiệm về các hoạt động của mình trên ứng dụng.',
          'Đồng ý với các điều khoản sử dụng và chính sách bảo mật của ứng dụng.',
        ],
      },
      {
        title: '3.1. Quyền của tài xế',
        bullets: [
          'Được đăng ký và sử dụng các chức năng dành cho tài xế trên ứng dụng.',
          'Được tiếp nhận, lựa chọn và thực hiện chuyến đi theo cơ chế hoạt động của nền tảng.',
          'Được cung cấp thông tin cần thiết về chuyến đi, khách hàng và lộ trình.',
          'Được theo dõi lịch sử chuyến đi, doanh thu và các khoản thanh toán.',
          'Được hỗ trợ khi phát sinh sự cố trong quá trình sử dụng ứng dụng.',
          'Được gửi phản ánh, khiếu nại liên quan đến hoạt động của nền tảng.',
        ],
      },
      {
        title: '3.2. Nghĩa vụ của tài xế',
        bullets: [
          'Cung cấp thông tin đăng ký chính xác và cập nhật khi có thay đổi.',
          'Không cho người khác mượn, thuê hoặc sử dụng tài khoản tài xế của mình.',
          'Tuân thủ quy định pháp luật về giao thông đường bộ.',
          'Đảm bảo phương tiện đủ điều kiện tham gia giao thông.',
          'Không có hành vi gian lận, giả mạo chuyến đi hoặc thao túng hệ thống.',
          'Tôn trọng khách hàng, không có hành vi phân biệt đối xử, quấy rối hoặc đe dọa khách hàng.',
          'Bảo mật thông tin khách hàng và không sử dụng thông tin cho mục đích cá nhân.',
          'Không thực hiện các hành vi gây ảnh hưởng đến uy tín và hoạt động của nền tảng.',
        ],
      },
      {
        title: '4. Quy định về chuyến đi',
        bullets: [
          'Tài xế có trách nhiệm kiểm tra thông tin chuyến đi trước khi xác nhận.',
          'Không tự ý thay đổi giá cước, lộ trình hoặc các thông tin chuyến đi trái với quy định của ứng dụng.',
          'Không tự ý hủy chuyến khi không có lý do chính đáng.',
          'Thực hiện chuyến đi đúng thông tin đã xác nhận.',
          'Chủ động thông báo cho khách hàng và bộ phận hỗ trợ khi xảy ra sự cố.',
          'Hoàn thành chuyến đi trung thực, đúng thực tế.',
        ],
      },
      {
        title: '5. Thanh toán và doanh thu',
        bullets: [
          'Doanh thu của tài xế được ghi nhận dựa trên các chuyến đi hợp lệ.',
          'Các khoản phí dịch vụ, chiết khấu hoặc nghĩa vụ thanh toán khác (nếu có) được áp dụng theo chính sách công bố của nền tảng.',
          'Tài xế có trách nhiệm kiểm tra thông tin doanh thu và phản ánh kịp thời nếu phát hiện sai lệch.',
          'Việc thanh toán được thực hiện theo phương thức và chu kỳ do nền tảng quy định.',
        ],
      },
      {
        title: '6. Tạm khóa và chấm dứt tài khoản',
        paragraphs: ['Ứng dụng có quyền tạm khóa, hạn chế hoặc chấm dứt tài khoản tài xế trong các trường hợp:'],
        bullets: [
          'Cung cấp thông tin giả mạo hoặc không chính xác.',
          'Vi phạm các điều khoản sử dụng.',
          'Có hành vi gian lận, trục lợi hoặc gây thiệt hại cho khách hàng và nền tảng.',
          'Sử dụng ứng dụng vào mục đích trái pháp luật.',
          'Có hành vi gây mất an toàn cho khách hàng hoặc cộng đồng.',
          'Theo yêu cầu của cơ quan nhà nước có thẩm quyền.',
        ],
        footer: 'Tùy theo mức độ vi phạm, nền tảng có thể yêu cầu tài xế giải trình trước khi áp dụng biện pháp xử lý, trừ trường hợp cần xử lý khẩn cấp để bảo đảm an toàn.',
      },
      {
        title: '7. Giới hạn trách nhiệm',
        paragraphs: ['Nền tảng nỗ lực duy trì hoạt động ổn định và bảo đảm chất lượng dịch vụ. Tuy nhiên, nền tảng không chịu trách nhiệm đối với những thiệt hại phát sinh từ:'],
        bullets: [
          'Lỗi thiết bị, kết nối mạng hoặc hệ thống nằm ngoài khả năng kiểm soát hợp lý.',
          'Hành vi vi phạm pháp luật của tài xế hoặc bên thứ ba.',
          'Việc tài xế cung cấp thông tin không chính xác.',
          'Các sự kiện bất khả kháng theo quy định pháp luật.',
        ],
        footer: 'Quy định này không loại trừ các trách nhiệm mà nền tảng phải thực hiện theo quy định pháp luật.',
      },
      {
        title: '8. Thay đổi điều khoản',
        paragraphs: ['Nền tảng có quyền cập nhật, sửa đổi hoặc bổ sung điều khoản sử dụng khi cần thiết. Những thay đổi quan trọng sẽ được thông báo đến tài xế thông qua ứng dụng hoặc các phương thức liên lạc phù hợp.'],
      },
    ],
  },
  {
    key: 'privacy',
    title: 'PHẦN II. CHÍNH SÁCH BẢO MẬT VÀ QUYỀN RIÊNG TƯ',
    sections: [
      {
        title: '1. Thông tin được thu thập',
        paragraphs: ['Khi đăng ký và sử dụng ứng dụng, chúng tôi có thể thu thập các thông tin sau:'],
        bullets: [
          'Thông tin cá nhân: Họ tên, số điện thoại, ngày sinh, email.',
          'Thông tin định danh: CCCD/CMND và hình ảnh giấy tờ liên quan.',
          'Thông tin phương tiện: Biển số xe, loại xe, giấy đăng ký xe và giấy tờ liên quan.',
          'Thông tin tài khoản: Tên đăng nhập, lịch sử đăng nhập và trạng thái tài khoản.',
          'Thông tin vị trí: Vị trí GPS trong quá trình sử dụng ứng dụng và thực hiện chuyến đi.',
          'Thông tin hoạt động: Lịch sử chuyến đi, doanh thu, giao dịch và phản hồi từ khách hàng.',
          'Thông tin thiết bị: Hệ điều hành, mã thiết bị và dữ liệu kỹ thuật phục vụ vận hành ứng dụng.',
        ],
      },
      {
        title: '2. Mục đích sử dụng thông tin',
        paragraphs: ['Thông tin cá nhân được sử dụng nhằm:'],
        bullets: [
          'Xác minh danh tính và điều kiện đăng ký tài xế.',
          'Quản lý tài khoản và xác thực người dùng.',
          'Kết nối tài xế với khách hàng.',
          'Điều phối chuyến đi và hỗ trợ xác định vị trí.',
          'Theo dõi lịch sử chuyến đi và quản lý doanh thu.',
          'Xử lý khiếu nại, tranh chấp và các vấn đề phát sinh.',
          'Phát hiện, ngăn chặn hành vi gian lận và bảo đảm an toàn.',
          'Cải thiện chất lượng và trải nghiệm sử dụng ứng dụng.',
        ],
      },
      {
        title: '3. Quyền truy cập vị trí',
        paragraphs: ['Ứng dụng có thể yêu cầu quyền truy cập vị trí GPS của thiết bị để:'],
        bullets: [
          'Xác định vị trí hiện tại của tài xế.',
          'Hỗ trợ tìm kiếm và tiếp nhận chuyến đi.',
          'Theo dõi hành trình trong quá trình thực hiện chuyến đi.',
          'Cung cấp thông tin vị trí cho khách hàng và bộ phận điều phối khi cần thiết.',
        ],
        footer: 'Một số chức năng có thể yêu cầu quyền truy cập vị trí ngay cả khi ứng dụng chạy nền. Tài xế có thể quản lý quyền truy cập này trong phần cài đặt thiết bị, tuy nhiên việc từ chối có thể ảnh hưởng đến khả năng sử dụng một số tính năng.',
      },
      {
        title: '4. Chia sẻ thông tin',
        paragraphs: ['Thông tin tài xế có thể được chia sẻ trong phạm vi cần thiết với:'],
        bullets: [
          'Khách hàng sử dụng dịch vụ: Các thông tin cần thiết để nhận diện tài xế, phương tiện và theo dõi chuyến đi.',
          'Đơn vị cung cấp dịch vụ kỹ thuật: Nhằm vận hành, bảo trì và nâng cấp hệ thống.',
          'Đối tác thanh toán: Phục vụ xử lý các giao dịch liên quan.',
          'Cơ quan nhà nước: Khi có yêu cầu hợp pháp theo quy định pháp luật.',
        ],
        footer: 'Chúng tôi không mua bán hoặc trao đổi thông tin cá nhân của tài xế vì mục đích thương mại trái với chính sách bảo mật.',
      },
      {
        title: '5. Bảo vệ thông tin cá nhân',
        paragraphs: ['Chúng tôi áp dụng các biện pháp kỹ thuật và quản lý phù hợp nhằm:'],
        bullets: [
          'Ngăn chặn truy cập trái phép vào dữ liệu cá nhân.',
          'Bảo vệ thông tin tài khoản và dữ liệu giao dịch.',
          'Kiểm soát quyền truy cập dữ liệu của nhân sự.',
          'Sao lưu và bảo vệ dữ liệu nhằm hạn chế nguy cơ mất mát.',
          'Phát hiện và xử lý các sự cố liên quan đến an toàn thông tin.',
        ],
      },
      {
        title: '6. Thời gian lưu trữ thông tin',
        paragraphs: [
          'Thông tin cá nhân được lưu trữ trong thời gian cần thiết để phục vụ các mục đích đã thông báo, thực hiện nghĩa vụ hợp đồng và đáp ứng yêu cầu lưu trữ theo quy định pháp luật.',
          'Khi không còn nhu cầu sử dụng, dữ liệu sẽ được xóa, hủy hoặc ẩn danh theo quy định áp dụng, trừ trường hợp pháp luật yêu cầu tiếp tục lưu trữ.',
        ],
      },
      {
        title: '7. Quyền của tài xế đối với dữ liệu cá nhân',
        paragraphs: ['Tài xế có quyền:'],
        bullets: [
          'Được biết về việc thu thập và sử dụng dữ liệu cá nhân.',
          'Yêu cầu xem, truy cập và chỉnh sửa thông tin cá nhân.',
          'Yêu cầu xóa hoặc hạn chế xử lý dữ liệu trong phạm vi pháp luật cho phép.',
          'Rút lại sự đồng ý đối với hoạt động xử lý dữ liệu dựa trên sự đồng ý.',
          'Gửi khiếu nại hoặc yêu cầu giải đáp liên quan đến dữ liệu cá nhân.',
        ],
      },
      {
        title: '8. Liên hệ và hỗ trợ',
        paragraphs: ['Nếu có thắc mắc hoặc yêu cầu liên quan đến điều khoản sử dụng và chính sách bảo mật, tài xế có thể liên hệ với bộ phận hỗ trợ qua các kênh chính thức:'],
        bullets: [
          'Tổng đài hỗ trợ tài xế 24/7: 1900 1900',
          'Văn phòng: 96A Đ. Trần Phú, Hà Đông, Hà Nội',
          'Văn phòng: Số 97 Man Thiện, phường Tăng Nhơn Phú, TP. Hồ Chí Minh',
        ],
      },
    ],
  },
  {
    key: 'confirm',
    title: 'PHẦN III. XÁC NHẬN ĐỒNG Ý',
    sections: [
      {
        paragraphs: ['Bằng việc tích chọn ô xác nhận và nhấn nút Nộp hồ sơ, tài xế xác nhận rằng:'],
        bullets: [
          'Đã đọc, hiểu và đồng ý với Điều khoản sử dụng.',
          'Đã đọc và hiểu Chính sách bảo mật và quyền riêng tư.',
          'Cam kết cung cấp thông tin chính xác, trung thực.',
          'Đồng ý cho phép ứng dụng xử lý dữ liệu cá nhân theo các mục đích và phạm vi đã thông báo.',
          'Cam kết tuân thủ các quy định trong quá trình sử dụng ứng dụng.',
        ],
      },
    ],
  },
];

// Phần "thu thập & xử lý dữ liệu cá nhân": trích các mục liên quan từ Chính sách bảo mật
const PRIVACY_SECTIONS = TERMS_PARTS.find((p) => p.key === 'privacy').sections;
TERMS_PARTS.push({
  key: 'data',
  title: 'THU THẬP VÀ XỬ LÝ DỮ LIỆU CÁ NHÂN',
  sections: [0, 1, 2, 3, 5, 6].map((i) => PRIVACY_SECTIONS[i]),
});

const PART_HEADERS = {
  terms: { title: 'Điều khoản sử dụng', icon: 'document-text' },
  privacy: { title: 'Chính sách bảo mật', icon: 'shield-checkmark' },
  data: { title: 'Xử lý dữ liệu cá nhân', icon: 'server' },
  confirm: { title: 'Xác nhận đồng ý', icon: 'checkmark-done' },
};

const Section = ({ section }) => (
  <View style={styles.section}>
    {section.title ? <Text style={styles.sectionTitle}>{section.title}</Text> : null}
    {(section.paragraphs || []).map((p, i) => (
      <Text key={`p${i}`} style={styles.paragraph}>{p}</Text>
    ))}
    {(section.bullets || []).map((b, i) => (
      <View key={`b${i}`} style={styles.bulletRow}>
        <View style={styles.bulletDot} />
        <Text style={styles.bulletText}>{b}</Text>
      </View>
    ))}
    {section.footer ? <Text style={[styles.paragraph, { marginTop: 6 }]}>{section.footer}</Text> : null}
  </View>
);

// Popup toàn văn "Điều khoản sử dụng & Chính sách bảo mật" dành cho tài xế.
// initialPart: 'terms' | 'privacy' | 'data' | 'confirm' – chỉ hiển thị đúng phần này.
// onAgree (tùy chọn): bấm "Tôi đã đọc & đồng ý" để tích ô xác nhận tương ứng.
export default function DriverTermsModal({ visible, onClose, onAgree, initialPart = 'terms' }) {
  const part = TERMS_PARTS.find((p) => p.key === initialPart) || TERMS_PARTS[0];
  const header = PART_HEADERS[part.key] || PART_HEADERS.terms;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name={header.icon} size={22} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.headerTitle}>{header.title}</Text>
              <Text style={styles.headerSub}>Áp dụng cho ứng dụng tài xế VINFLASH</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.headerSpacer} />
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator>
            <Text style={styles.partTitle}>{part.title}</Text>
            {part.sections.map((s, i) => <Section key={i} section={s} />)}
          </ScrollView>

          <View style={styles.footerRow}>
            {onAgree ? (
              <>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
                  <Text style={styles.secondaryBtnText}>Đóng</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.primaryBtn, { flex: 2 }]} onPress={onAgree}>
                  <Text style={styles.primaryBtnText}>Tôi đã đọc & đồng ý</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={onClose}>
                <Text style={styles.primaryBtnText}>Đã hiểu</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24, maxHeight: '90%',
  },
  header: { flexDirection: 'row', alignItems: 'center', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  headerIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(14, 165, 233, 0.12)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  headerSpacer: { height: 12 },
  headerSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 },
  partTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primary, marginBottom: 10 },
  section: { marginBottom: 14 },
  sectionTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  paragraph: { fontSize: 13, color: '#334155', lineHeight: 20, marginBottom: 4 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4, paddingRight: 4 },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.primary, marginTop: 8, marginRight: 10 },
  bulletText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 20 },
  footerRow: { flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  primaryBtn: { backgroundColor: COLORS.primary, paddingVertical: 13, borderRadius: 14, alignItems: 'center' },
  primaryBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 13, borderRadius: 14, alignItems: 'center' },
  secondaryBtnText: { color: '#475569', fontSize: 14, fontWeight: '700' },
});
