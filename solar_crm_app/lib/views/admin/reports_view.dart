import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/lead_provider.dart';
import '../../core/utils/formatters.dart';

class ReportsView extends StatefulWidget {
  const ReportsView({super.key});
  @override
  State<ReportsView> createState() => _ReportsViewState();
}

class _ReportsViewState extends State<ReportsView> {
  static const sections = {
    'financials': 'Financials',
    'projects': 'Projects',
    'field-operations': 'Field operations',
    'warranty-amc': 'Warranty & AMC',
  };
  static const labels = {
    'totalInvoiced': 'Total invoiced',
    'totalCollected': 'Payments collected',
    'totalOutstanding': 'Outstanding',
    'totalOverdue': 'Overdue amount',
    'total': 'Total projects',
    'inProgress': 'In progress',
    'completed': 'Completed',
    'stalled': 'Stalled',
    'inspectionsDone': 'Inspections complete',
    'installationsActive': 'Active installations',
    'commissioningPending': 'Commissioning pending',
    'handoversComplete': 'Handovers complete',
    'activeContracts': 'Active contracts',
    'expiringThisMonth': 'Expiring this month',
    'serviceVisitsThisMonth': 'Visits this month',
    'pendingVisits': 'Pending visits',
    'contractTotal': 'Opening contract total',
    'received': 'Opening receipts including loans',
    'refundsPaid': 'Refunds paid',
    'refundDue': 'Refund due',
  };
  String section = 'financials';
  Map<String, dynamic> data = {};
  bool loading = true;
  String? error;
  int version = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => load());
  }

  Future<void> load() async {
    final request = ++version;
    setState(() {
      loading = true;
      error = null;
      data = {};
    });
    try {
      final response = await context.read<LeadProvider>().apiClient.dio.get(
        '/reports/$section',
      );
      if (response.data['success'] != true) throw Exception();
      if (mounted && request == version) {
        setState(() => data = Map<String, dynamic>.from(response.data['data']));
      }
    } catch (_) {
      if (mounted && request == version) {
        setState(
          () => error = 'Unable to load this report. Check access or retry.',
        );
      }
    } finally {
      if (mounted && request == version) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    // Customer refunds remain in the customer ledger. The legacy aggregate
    // report does not provide a scoped per-customer refund breakdown.
    final metrics = data;
    return Scaffold(
      appBar: AppBar(title: const Text('Reports')),
      body: RefreshIndicator(
        onRefresh: load,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            DropdownButtonFormField<String>(
              initialValue: section,
              decoration: const InputDecoration(labelText: 'Report'),
              items: sections.entries
                  .map(
                    (e) => DropdownMenuItem(value: e.key, child: Text(e.value)),
                  )
                  .toList(),
              onChanged: (v) {
                if (v != null) {
                  setState(() => section = v);
                  load();
                }
              },
            ),
            const SizedBox(height: 16),
            if (loading) const LinearProgressIndicator(),
            if (error != null) ...[
              Text(error!),
              TextButton(onPressed: load, child: const Text('Retry')),
            ],
            for (final e in metrics.entries.where(
              (e) => labels.containsKey(e.key) && e.value != null,
            ))
              Card(
                child: ListTile(
                  title: Text(labels[e.key]!),
                  trailing: Text(
                    section == 'financials'
                        ? Formatters.formatCurrency(
                            double.tryParse('${e.value}') ?? 0,
                          )
                        : '${e.value}',
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
              ),
            for (final key in [
              'statusCounts',
              'funnelCounts',
              'phaseCounts',
              'planCounts',
            ])
              if (data[key] is Map)
                ...Map<String, dynamic>.from(data[key]).entries.map(
                  (e) => ListTile(
                    title: Text(e.key),
                    trailing: Text('${e.value}'),
                  ),
                ),
          ],
        ),
      ),
    );
  }
}
