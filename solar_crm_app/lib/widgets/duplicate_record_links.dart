import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/customer_model.dart';
import '../models/lead_model.dart';
import '../providers/lead_provider.dart';
import '../views/admin/customers/customer_360_sheet.dart';
import '../views/admin/leads/lead_details_sheet.dart';
import '../views/projects/project_detail_view.dart';

class DuplicateRecordLinks extends StatelessWidget {
  final List<Map<String, dynamic>> links;
  const DuplicateRecordLinks({super.key, required this.links});
  Future<void> _open(BuildContext context, Map<String, dynamic> link) async {
    final kind = link['original_type'], id = link['original_id'];
    try {
      if (kind == 'project') {
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => ProjectDetailView(projectId: id)),
        );
        return;
      }
      final response = await context.read<LeadProvider>().apiClient.dio.get(
        '/${kind == 'lead' ? 'leads' : 'customers'}/$id',
      );
      if (!context.mounted) return;
      final data = Map<String, dynamic>.from(response.data['data']);
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => kind == 'lead'
            ? LeadDetailsSheet(lead: LeadModel.fromJson(data))
            : Customer360Sheet(customer: CustomerModel.fromJson(data)),
      );
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Original record is unavailable or belongs to another team.',
            ),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (links.isEmpty) return const SizedBox.shrink();
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Possible duplicate',
              style: TextStyle(fontWeight: FontWeight.bold),
            ),
            const Text('Review the original record before further action.'),
            for (final link in links)
              TextButton(
                onPressed: () => _open(context, link),
                child: Text(
                  'Original ${link['original_type']} #${link['original_id']}',
                ),
              ),
          ],
        ),
      ),
    );
  }
}
